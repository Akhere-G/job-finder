import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { BoardSnapshot, JobApi } from "../../../lib/ats/job-api";
import type { BoardAdapters } from "../../../lib/jobs/refresh-board";
import { EMBEDDING_MODEL_ID } from "../../../lib/embeddings/embedding-model";
import { executeSearchRun } from "../../../lib/matching/execute-search-run";
import { captureLogs } from "../auth/capture-logs";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  FRESHNESS_HOURS,
  NOW,
  createFreshBoard,
  createJob,
  findMatchesOf,
  findRun,
  findSavedSearch,
  insertRun,
  minutesFrom,
} from "../db/search-run-fixtures";
import { FakeEmbedder, vectorFor } from "../embeddings/embedding-test-helpers";
import {
  INITIAL_PROFILE_TEXT,
  INITIAL_SEARCH_TEXT,
  PROFILE_SUMMARY,
  SEARCH_CRITERIA,
  USER_EMAIL,
  createAccountWithSearch,
  findProfile,
  hashOf,
} from "../embeddings/query-embedding-fixtures";

const SECOND_EMAIL = "second.person@work.example";
const EDITED_VERSION = 2;
const LATER_RUN_MINUTES = 30;
const SECRET_ERROR_MESSAGE = "provider exploded with secret-token-123";

const idleAdapter: JobApi = {
  async fetchBoard(): Promise<BoardSnapshot> {
    return { complete: true, jobs: [] };
  },
};

const adapters: BoardAdapters = {
  greenhouse: idleAdapter,
  lever: idleAdapter,
  ashby: idleAdapter,
};

function runDeps(embedder?: FakeEmbedder) {
  return {
    db: testDb,
    adapters,
    now: () => NOW,
    freshnessHours: FRESHNESS_HOURS,
    ...(embedder && { embedder }),
  };
}

async function createCandidateJobs() {
  const board = await createFreshBoard();
  await createJob(board.id, { title: "Backend Engineer" });
  await createJob(board.id, { title: "Backend Engineer", description: "Go." });
  await createJob(board.id, { title: "Pastry Chef" });
}

async function matchSummaryOf(runId: string) {
  const matches = await findMatchesOf(runId);
  return matches.map((match) => ({
    jobId: match.jobId,
    rank: match.rank,
    finalScore: match.finalScore,
    reasons: match.reasons,
    missingInformation: match.missingInformation,
  }));
}

describe("search runs with an embedder", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  afterAll(endConnection);

  it("embeds the Profile and the saved search when a run executes", async () => {
    await createCandidateJobs();
    const { userId, savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();

    const result = await executeSearchRun(runDeps(embedder), run.id);

    expect(result.status).toBe("complete");
    expect(embedder.calls).toHaveLength(1);
    expect([...embedder.calls[0]].sort()).toEqual(
      [INITIAL_PROFILE_TEXT, INITIAL_SEARCH_TEXT].sort(),
    );
    expect(await findProfile(userId)).toMatchObject({
      embeddedInputHash: hashOf(INITIAL_PROFILE_TEXT),
      embeddingModel: EMBEDDING_MODEL_ID,
      embeddedAt: NOW,
      embedding: vectorFor(INITIAL_PROFILE_TEXT),
    });
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddedInputHash: hashOf(INITIAL_SEARCH_TEXT),
      embeddingModel: EMBEDDING_MODEL_ID,
      embeddedAt: NOW,
      embedding: vectorFor(INITIAL_SEARCH_TEXT),
    });
    expect((await matchSummaryOf(run.id)).length).toBeGreaterThan(0);
  });

  it("does not embed again when the next run finds the Profile and search unchanged", async () => {
    await createCandidateJobs();
    const { savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    await executeSearchRun(runDeps(embedder), run.id);
    const nextRun = await insertRun(savedSearchId, {
      criteriaSnapshot: SEARCH_CRITERIA,
      requestedAt: minutesFrom(NOW, LATER_RUN_MINUTES),
    });

    const result = await executeSearchRun(runDeps(embedder), nextRun.id);

    expect(result.status).toBe("complete");
    expect(embedder.calls).toHaveLength(1);
  });

  it("supersedes a run for an older criteria_version without embedding the saved search", async () => {
    const { userId, savedSearchId, run } = await createAccountWithSearch({
      criteriaVersion: EDITED_VERSION,
      runCriteriaVersion: 1,
    });
    const embedder = new FakeEmbedder();

    const result = await executeSearchRun(runDeps(embedder), run.id);

    expect(result.status).toBe("superseded");
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddingInputHash: null,
      embedding: null,
    });
    expect((await findProfile(userId)).embeddedInputHash).toBe(
      hashOf(INITIAL_PROFILE_TEXT),
    );
  });

  it("completes with the matches a run without an embedder produces when the provider fails, and logs the failure code only", async () => {
    await createCandidateJobs();
    const withoutEmbedder = await createAccountWithSearch();
    const withFailingEmbedder = await createAccountWithSearch({
      email: SECOND_EMAIL,
    });
    const embedder = new FakeEmbedder();
    embedder.failFromCall = 1;
    await executeSearchRun(runDeps(), withoutEmbedder.run.id);
    const readLogs = captureLogs();

    const result = await executeSearchRun(
      runDeps(embedder),
      withFailingEmbedder.run.id,
    );

    const logs = readLogs();
    expect(result.status).toBe("complete");
    expect(embedder.calls).toHaveLength(1);
    expect(await matchSummaryOf(withFailingEmbedder.run.id)).toEqual(
      await matchSummaryOf(withoutEmbedder.run.id),
    );
    expect(await findRun(withFailingEmbedder.run.id)).toMatchObject({
      status: "complete",
      errorCode: null,
      candidateCount: (await findRun(withoutEmbedder.run.id)).candidateCount,
      resultCount: (await findRun(withoutEmbedder.run.id)).resultCount,
      scoringMethod: "rules",
    });
    expect(await findProfile(withFailingEmbedder.userId)).toMatchObject({
      embedding: null,
      embeddedInputHash: null,
    });
    expect(
      await findSavedSearch(withFailingEmbedder.savedSearchId),
    ).toMatchObject({ embedding: null, embeddedInputHash: null });
    expect(logs.match(/"event":"embedding_failed"/g)).toHaveLength(1);
    expect(logs.match(/"event"/g)).toHaveLength(1);
    expect(logs).toContain(`"searchRunId":"${withFailingEmbedder.run.id}"`);
    expect(logs).toContain('"code":"unavailable"');
    for (const sensitive of [
      PROFILE_SUMMARY,
      "payment APIs",
      USER_EMAIL,
      SECOND_EMAIL,
      "backend engineer",
    ]) {
      expect(logs).not.toContain(sensitive);
    }
  });

  it("completes and logs an unknown code when the embedding step fails unexpectedly", async () => {
    await createCandidateJobs();
    const { run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    embedder.beforeAnswering = async () => {
      throw new Error(SECRET_ERROR_MESSAGE);
    };
    const readLogs = captureLogs();

    const result = await executeSearchRun(runDeps(embedder), run.id);

    const logs = readLogs();
    expect(result.status).toBe("complete");
    expect(logs.match(/"event":"embedding_failed"/g)).toHaveLength(1);
    expect(logs).toContain('"code":"unknown"');
    expect(logs).not.toContain("secret-token-123");
    expect(logs).not.toContain("provider exploded");
    expect((await findRun(run.id)).errorCode).toBeNull();
  });

  it("embeds nothing and behaves as before when no embedder is supplied", async () => {
    await createCandidateJobs();
    const { userId, savedSearchId, run } = await createAccountWithSearch();

    const result = await executeSearchRun(runDeps(), run.id);

    expect(result.status).toBe("complete");
    expect(await findProfile(userId)).toMatchObject({
      embeddingInputHash: null,
      embedding: null,
      embeddedInputHash: null,
    });
    expect(await findSavedSearch(savedSearchId)).toMatchObject({
      embeddingInputHash: null,
      embedding: null,
      embeddedInputHash: null,
    });
    expect((await matchSummaryOf(run.id)).length).toBeGreaterThan(0);
  });
});
