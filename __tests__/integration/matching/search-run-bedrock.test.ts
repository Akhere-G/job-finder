import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { boardAdapters } from "../../../lib/ats/board-adapters";
import { HYBRID_SCORING_VERSION } from "../../../lib/config/parse-config";
import { createBedrockEmbedder } from "../../../lib/embeddings/bedrock-embedder";
import { EMBEDDING_MODEL_ID } from "../../../lib/embeddings/embedding-model";
import { createPacedEmbedder } from "../../../lib/embeddings/paced-embedder";
import { executeSearchRun } from "../../../lib/matching/execute-search-run";
import { RULES_SCORING_VERSION } from "../../../lib/matching/rank-catalogue";
import { createMatchingHandler } from "../../../workers/matching";
import type { WorkerRuntime } from "../../../workers/runtime/worker-runtime";
import {
  createFakeBedrockHttp,
  FAKE_CREDENTIALS,
  inputTextOf,
  throttledReply,
  titanReply,
  type Responder,
} from "../../unit/embeddings/fake-bedrock-http";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import { sparseVector } from "../db/embedding-vectors";
import {
  NOW,
  createFreshBoard,
  createJob,
  findMatchesOf,
  findRun,
} from "../db/search-run-fixtures";
import {
  EDITED_SEARCH_TEXT,
  INITIAL_PROFILE_TEXT,
  INITIAL_SEARCH_TEXT,
  PROFILE_SUMMARY,
  USER_EMAIL,
  createAccountWithSearch,
  editSearchCriteria,
} from "../embeddings/query-embedding-fixtures";

const JOB_HASH = "e".repeat(64);
const NO_PACING_MS = 0;
const EDITED_CRITERIA_VERSION = 2;
const QUEUE_ARN = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-matching";

function fakeBedrock(
  responder: Responder = (request) => titanReply(inputTextOf(request)),
) {
  const http = createFakeBedrockHttp(responder);
  const embedder = createPacedEmbedder(
    createBedrockEmbedder({
      requestHandler: http.requestHandler,
      credentials: FAKE_CREDENTIALS,
    }),
    { intervalMs: NO_PACING_MS },
  );
  return { embedder, embeddedTexts: () => http.requests.map(inputTextOf) };
}

function runtimeWith(
  embedder: WorkerRuntime["embedder"],
  matchingEmbedder: WorkerRuntime["matchingEmbedder"],
): WorkerRuntime {
  return {
    db: testDb,
    adapters: boardAdapters,
    embedder,
    matchingEmbedder,
    now: () => NOW,
  };
}

function matchingHandlerFor(runtime: WorkerRuntime) {
  return createMatchingHandler({
    loadRuntime: async () => runtime,
    executeSearchRun,
    logger: { info: () => undefined, error: () => undefined },
  });
}

function queueEventFor(searchRunId: string) {
  return {
    Records: [
      {
        messageId: "message-1",
        receiptHandle: "receipt-message-1",
        body: JSON.stringify({ schemaVersion: 1, searchRunId }),
        attributes: { ApproximateReceiveCount: "1" },
        messageAttributes: {},
        md5OfBody: "00000000000000000000000000000000",
        eventSource: "aws:sqs",
        eventSourceARN: QUEUE_ARN,
        awsRegion: "eu-west-2",
      },
    ],
  };
}

async function createEmbeddedJob() {
  const board = await createFreshBoard();
  return createJob(board.id, {
    title: "Backend Engineer",
    embeddingInputHash: JOB_HASH,
    embedding: sparseVector([[0, 1]]),
    embeddedInputHash: JOB_HASH,
    embeddingModel: EMBEDDING_MODEL_ID,
    embeddedAt: NOW,
  });
}

describe("search runs at the Bedrock boundary", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("embeds the profile and search through Bedrock and records a hybrid run with a breakdown on every match", async () => {
    await createEmbeddedJob();
    const { run } = await createAccountWithSearch();
    const bedrock = fakeBedrock();

    const result = await matchingHandlerFor(
      runtimeWith(bedrock.embedder, bedrock.embedder),
    )(queueEventFor(run.id));

    expect(result).toEqual({ batchItemFailures: [] });
    expect(bedrock.embeddedTexts().toSorted()).toEqual(
      [INITIAL_PROFILE_TEXT, INITIAL_SEARCH_TEXT].toSorted(),
    );
    expect(await findRun(run.id)).toMatchObject({
      status: "complete",
      scoringMethod: "hybrid",
      scoringVersion: HYBRID_SCORING_VERSION,
    });
    const matches = await findMatchesOf(run.id);
    expect(matches.length).toBeGreaterThan(0);
    for (const match of matches) {
      expect(match.scoreBreakdown).toMatchObject({
        searchSimilarity: expect.any(Number),
      });
    }
  });

  it("falls back to rules when Bedrock throttles and logs only the failure code", async () => {
    await createEmbeddedJob();
    const { run } = await createAccountWithSearch();
    const bedrock = fakeBedrock(() => throttledReply());
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    const result = await executeSearchRun(
      { db: testDb, now: () => NOW, embedder: bedrock.embedder },
      run.id,
    );

    const lines = logged.mock.calls.map((call) => String(call[0]));
    logged.mockRestore();
    expect(result.status).toBe("complete");
    expect(await findRun(run.id)).toMatchObject({
      scoringMethod: "rules",
      scoringVersion: RULES_SCORING_VERSION,
    });
    const failure = lines.find((line) => line.includes("embedding_failed"));
    expect(failure && JSON.parse(failure)).toEqual({
      event: "embedding_failed",
      searchRunId: run.id,
      code: "throttled",
    });
    const output = lines.join("\n");
    for (const privateText of [
      PROFILE_SUMMARY,
      USER_EMAIL,
      INITIAL_SEARCH_TEXT,
    ]) {
      expect(output).not.toContain(privateText);
    }
  });

  it("ranks by rules and sends Bedrock nothing when the runtime is switched to rules only", async () => {
    await createEmbeddedJob();
    const { run } = await createAccountWithSearch();
    const bedrock = fakeBedrock();

    const result = await matchingHandlerFor(
      runtimeWith(bedrock.embedder, undefined),
    )(queueEventFor(run.id));

    expect(result).toEqual({ batchItemFailures: [] });
    expect(bedrock.embeddedTexts()).toEqual([]);
    expect(await findRun(run.id)).toMatchObject({
      status: "complete",
      scoringMethod: "rules",
      scoringVersion: RULES_SCORING_VERSION,
    });
  });

  it("re-embeds a search whose criteria changed and ranks the new run with hybrid", async () => {
    await createEmbeddedJob();
    const { run, savedSearchId } = await createAccountWithSearch();
    const bedrock = fakeBedrock();
    const deps = { db: testDb, now: () => NOW, embedder: bedrock.embedder };
    await executeSearchRun(deps, run.id);
    const editedRun = await editSearchCriteria(
      savedSearchId,
      EDITED_CRITERIA_VERSION,
    );

    await executeSearchRun(deps, editedRun.id);

    expect(bedrock.embeddedTexts().at(-1)).toBe(EDITED_SEARCH_TEXT);
    expect(
      bedrock.embeddedTexts().filter((text) => text === INITIAL_PROFILE_TEXT),
    ).toHaveLength(1);
    expect(await findRun(editedRun.id)).toMatchObject({
      status: "complete",
      scoringMethod: "hybrid",
      scoringVersion: HYBRID_SCORING_VERSION,
    });
  });
});
