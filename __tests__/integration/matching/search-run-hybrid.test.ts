import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { HYBRID_WEIGHTS } from "../../../lib/config/parse-config";
import { EMBEDDING_MODEL_ID } from "../../../lib/embeddings/embedding-model";
import { executeSearchRun } from "../../../lib/matching/execute-search-run";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  sparseVector,
  TEST_EMBEDDING_DIMENSIONS,
} from "../db/embedding-vectors";
import {
  FRESHNESS_HOURS,
  NOW,
  createFreshBoard,
  createJob,
  findMatchesOf,
  findRun,
  insertRun,
  minutesFrom,
} from "../db/search-run-fixtures";
import { FakeEmbedder } from "../embeddings/embedding-test-helpers";
import {
  INITIAL_PROFILE_TEXT,
  INITIAL_SEARCH_TEXT,
  SEARCH_CRITERIA,
  createAccountWithSearch,
} from "../embeddings/query-embedding-fixtures";

const JOB_HASH = "d".repeat(64);
const SEARCH_AXIS = INITIAL_SEARCH_TEXT.length % TEST_EMBEDDING_DIMENSIONS;
const PROFILE_AXIS = INITIAL_PROFILE_TEXT.length % TEST_EMBEDDING_DIMENSIONS;
const UNRELATED_AXIS = TEST_EMBEDDING_DIMENSIONS - 2;
const LATER_RUN_MINUTES = 30;
const RULES_SCORE_OF_MATCHING_JOB = 70;
const RULES_SCORE_OF_OTHER_TITLE = 30;
const BACKEND_TITLE = "Backend Engineer";
const OTHER_TITLE = "Payments Operations Specialist";
const UNRELATED_TITLE = "Pastry Chef";
const SIMILARITIES_FOR_REPEAT_RUN = [0.9, 0.9, 0.7, 0.3];

function runDeps(embedder?: FakeEmbedder) {
  return {
    db: testDb,
    now: () => NOW,
    freshnessHours: FRESHNESS_HOURS,
    ...(embedder && { embedder }),
  };
}

function embeddedAt(components: readonly (readonly [number, number])[]) {
  return {
    embeddingInputHash: JOB_HASH,
    embedding: sparseVector(components),
    embeddedInputHash: JOB_HASH,
    embeddingModel: EMBEDDING_MODEL_ID,
    embeddedAt: NOW,
  };
}

function similarToSearch(similarity: number) {
  return embeddedAt([
    [SEARCH_AXIS, similarity],
    [UNRELATED_AXIS, Math.sqrt(1 - similarity * similarity)],
  ]);
}

function similarToSearchAndProfile(
  searchSimilarity: number,
  profileSimilarity: number,
) {
  return embeddedAt([
    [SEARCH_AXIS, searchSimilarity],
    [PROFILE_AXIS, profileSimilarity],
  ]);
}

type Breakdown = {
  rules: number;
  searchSimilarity: number | null;
  profileSimilarity: number | null;
  weights: {
    rules: number;
    searchSimilarity: number;
    profileSimilarity: number;
  };
};

function isBreakdown(value: unknown): value is Breakdown {
  return typeof value === "object" && value !== null && "weights" in value;
}

function breakdownOf(match: { scoreBreakdown: unknown }): Breakdown {
  if (!isBreakdown(match.scoreBreakdown)) {
    throw new Error("Match has no score breakdown");
  }
  return match.scoreBreakdown;
}

async function completedHybridRun(options: { withProfile?: boolean } = {}) {
  const account = await createAccountWithSearch(options);
  const result = await executeSearchRun(
    runDeps(new FakeEmbedder()),
    account.run.id,
  );
  expect(result.status).toBe("complete");
  return account;
}

async function summaryOf(runId: string) {
  const matches = await findMatchesOf(runId);
  return matches.map((match) => ({
    jobId: match.jobId,
    rank: match.rank,
    finalScore: match.finalScore,
    scoreBreakdown: match.scoreBreakdown,
  }));
}

describe("search runs with hybrid ranking", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("records hybrid-v2 when the rules part of the blend is scorer v2", async () => {
    const board = await createFreshBoard();
    await createJob(board.id, {
      title: BACKEND_TITLE,
      ...similarToSearchAndProfile(0.6, 0.8),
    });
    const account = await createAccountWithSearch();

    await executeSearchRun(
      { ...runDeps(new FakeEmbedder()), rulesScoringVersion: "rules-v2" },
      account.run.id,
    );

    expect(await findRun(account.run.id)).toMatchObject({
      status: "complete",
      scoringMethod: "hybrid",
      scoringVersion: "hybrid-v2",
    });
  });

  it("records the hybrid method and version and stores the weighted breakdown on each match", async () => {
    const board = await createFreshBoard();
    const job = await createJob(board.id, {
      title: BACKEND_TITLE,
      ...similarToSearchAndProfile(0.6, 0.8),
    });

    const { run } = await completedHybridRun();

    expect(await findRun(run.id)).toMatchObject({
      status: "complete",
      scoringMethod: "hybrid",
      scoringVersion: "hybrid-v1",
    });
    const [match] = await findMatchesOf(run.id);
    expect(match.jobId).toBe(job.id);
    expect(match.finalScore).toBe(69);
    expect(breakdownOf(match)).toMatchObject({
      rules: RULES_SCORE_OF_MATCHING_JOB,
      searchSimilarity: 60,
      profileSimilarity: 80,
      weights: HYBRID_WEIGHTS,
    });
  });

  it("still ranks with the search similarity when the person has no Profile embedding", async () => {
    const board = await createFreshBoard();
    await createJob(board.id, {
      title: BACKEND_TITLE,
      ...similarToSearch(0.6),
    });

    const { run } = await completedHybridRun({ withProfile: false });

    const [match] = await findMatchesOf(run.id);
    expect(await findRun(run.id)).toMatchObject({ scoringMethod: "hybrid" });
    expect(match.finalScore).toBe(67);
    expect(breakdownOf(match)).toMatchObject({
      rules: RULES_SCORE_OF_MATCHING_JOB,
      searchSimilarity: 60,
      profileSimilarity: null,
    });
    expect(breakdownOf(match).weights.profileSimilarity).toBe(0);
  });

  it.each([
    ["no embedder is supplied", false],
    ["the embedding provider fails", true],
  ])(
    "ranks with rules only and stores no breakdown when %s",
    async (_case, withFailingEmbedder) => {
      const board = await createFreshBoard();
      await createJob(board.id, {
        title: BACKEND_TITLE,
        ...similarToSearch(0.9),
      });
      await createJob(board.id, { title: UNRELATED_TITLE });
      const { run } = await createAccountWithSearch();
      const embedder = withFailingEmbedder ? new FakeEmbedder() : undefined;
      if (embedder) embedder.failFromCall = 1;

      const result = await executeSearchRun(runDeps(embedder), run.id);

      expect(result.status).toBe("complete");
      expect(await findRun(run.id)).toMatchObject({
        scoringMethod: "rules",
        scoringVersion: "rules-v1.1",
      });
      const matches = await findMatchesOf(run.id);
      expect(matches).toHaveLength(2);
      for (const match of matches) {
        expect(match.scoreBreakdown).toBeNull();
      }
    },
  );

  it("finds a job without an embedding through its title and scores it by the rules alone", async () => {
    const board = await createFreshBoard();
    const embedded = await createJob(board.id, {
      title: BACKEND_TITLE,
      ...similarToSearch(0.6),
    });
    const withoutEmbedding = await createJob(board.id, {
      title: `Senior ${BACKEND_TITLE}`,
    });
    const unrelated = await createJob(board.id, { title: UNRELATED_TITLE });

    const { run } = await completedHybridRun({ withProfile: false });

    const matches = await findMatchesOf(run.id);
    const jobIds = matches.map((match) => match.jobId);
    expect(jobIds).toContain(embedded.id);
    expect(jobIds).toContain(withoutEmbedding.id);
    expect(jobIds).not.toContain(unrelated.id);
    const found = matches.find((match) => match.jobId === withoutEmbedding.id);
    expect(found?.finalScore).toBe(RULES_SCORE_OF_MATCHING_JOB);
    expect(found && breakdownOf(found)).toMatchObject({
      searchSimilarity: null,
      profileSimilarity: null,
    });
  });

  it("ranks a job close in meaning above an equally rule-scored job far in meaning", async () => {
    const board = await createFreshBoard();
    const far = await createJob(board.id, {
      title: UNRELATED_TITLE,
      ...similarToSearch(0.1),
    });
    const close = await createJob(board.id, {
      title: OTHER_TITLE,
      ...similarToSearch(0.95),
    });

    const { run } = await completedHybridRun({ withProfile: false });

    const matches = await findMatchesOf(run.id);
    expect(matches.map((match) => match.jobId)).toEqual([close.id, far.id]);
    expect(breakdownOf(matches[0]).rules).toBe(RULES_SCORE_OF_OTHER_TITLE);
    expect(breakdownOf(matches[0]).searchSimilarity).toBe(95);
  });

  it("explains matches in plain language without percentages or similarity numbers", async () => {
    const board = await createFreshBoard();
    await createJob(board.id, {
      title: BACKEND_TITLE,
      ...similarToSearch(0.99),
    });
    await createJob(board.id, {
      title: OTHER_TITLE,
      ...similarToSearch(0.95),
    });
    await createJob(board.id, { title: UNRELATED_TITLE });

    const { run } = await completedHybridRun();

    expect(await findRun(run.id)).toMatchObject({ scoringMethod: "hybrid" });
    const matches = await findMatchesOf(run.id);
    expect(matches.length).toBeGreaterThan(0);
    for (const match of matches) {
      const text = [...match.reasons, ...match.missingInformation].join(" ");
      expect(text).not.toMatch(/%|percent/i);
      expect(text).not.toMatch(/\d/);
    }
  });

  it("returns the same jobs, order, scores and breakdowns when the search runs again", async () => {
    const board = await createFreshBoard();
    for (const [index, similarity] of SIMILARITIES_FOR_REPEAT_RUN.entries()) {
      await createJob(board.id, {
        title: `${OTHER_TITLE} ${index + 1}`,
        ...similarToSearch(similarity),
      });
    }
    await createJob(board.id, { title: BACKEND_TITLE });
    const { savedSearchId, run } = await createAccountWithSearch();
    const embedder = new FakeEmbedder();
    await executeSearchRun(runDeps(embedder), run.id);
    const nextRun = await insertRun(savedSearchId, {
      criteriaSnapshot: SEARCH_CRITERIA,
      requestedAt: minutesFrom(NOW, LATER_RUN_MINUTES),
    });

    await executeSearchRun(runDeps(embedder), nextRun.id);

    const first = await summaryOf(run.id);
    expect(await findRun(nextRun.id)).toMatchObject({
      scoringMethod: "hybrid",
    });
    expect(first).toHaveLength(SIMILARITIES_FOR_REPEAT_RUN.length + 1);
    for (const match of first) {
      expect(match.scoreBreakdown).not.toBeNull();
    }
    expect(await summaryOf(nextRun.id)).toEqual(first);
  });

  it("stores one match for postings that share employer, title and location", async () => {
    const board = await createFreshBoard();
    await createJob(board.id, {
      title: BACKEND_TITLE,
      ...similarToSearch(0.6),
      firstSeenAt: minutesFrom(NOW, -LATER_RUN_MINUTES),
    });
    const newer = await createJob(board.id, {
      title: BACKEND_TITLE,
      ...similarToSearch(0.6),
      firstSeenAt: NOW,
    });

    const { run } = await completedHybridRun();

    const matches = await findMatchesOf(run.id);
    expect(matches.map((match) => match.jobId)).toEqual([newer.id]);
  });
});
