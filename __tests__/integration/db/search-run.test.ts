import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { jobs } from "../../../db/job-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { searchRuns } from "../../../db/search-run-schema";
import {
  captureDatabaseError,
  CHECK_VIOLATION,
  FOREIGN_KEY_VIOLATION,
  UNIQUE_VIOLATION,
} from "./database-error";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "./index";
import { accountFactories } from "./account-factories";
import {
  createFreshBoard,
  createJob,
  createSavedSearch,
  findMatchesOf,
  findRun,
  findRunsOf,
  findSavedSearch,
  insertMatch,
  insertRun,
} from "./search-run-fixtures";

const MAX_SCORE = 100;

async function createRunWithJob() {
  const savedSearch = await createSavedSearch();
  const board = await createFreshBoard();
  const job = await createJob(board.id);
  const run = await insertRun(savedSearch.id);
  return { savedSearch, job, run };
}

describe("search runs and job matches constraints", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("starts a run pending with full coverage", async () => {
    const savedSearch = await createSavedSearch();

    const run = await insertRun(savedSearch.id);

    expect(await findRun(run.id)).toMatchObject({
      status: "pending",
      partialCoverage: false,
      scoringMethod: null,
      completedAt: null,
    });
  });

  it("rejects two runs with the same idempotency key", async () => {
    const savedSearch = await createSavedSearch();
    await insertRun(savedSearch.id, { idempotencyKey: "same-key" });

    const error = await captureDatabaseError(
      insertRun(savedSearch.id, { idempotencyKey: "same-key" }),
    );

    expect(error).toMatchObject({ code: UNIQUE_VIOLATION });
  });

  it("deletes a search's runs and their matches with the search", async () => {
    const { savedSearch, job, run } = await createRunWithJob();
    await insertMatch(run.id, job.id);

    await testDb
      .delete(savedSearches)
      .where(eq(savedSearches.id, savedSearch.id));

    expect(await findRunsOf(savedSearch.id)).toEqual([]);
    expect(await findMatchesOf(run.id)).toEqual([]);
  });

  it("clears the latest run pointer when that run is deleted", async () => {
    const savedSearch = await createSavedSearch();
    const run = await insertRun(savedSearch.id);
    await testDb
      .update(savedSearches)
      .set({ latestSearchRunId: run.id })
      .where(eq(savedSearches.id, savedSearch.id));

    await testDb.delete(searchRuns).where(eq(searchRuns.id, run.id));

    expect(await findSavedSearch(savedSearch.id)).toMatchObject({
      latestSearchRunId: null,
    });
  });

  it("rejects deleting a job that a run has matched", async () => {
    const { job, run } = await createRunWithJob();
    await insertMatch(run.id, job.id);

    const error = await captureDatabaseError(
      testDb.delete(jobs).where(eq(jobs.id, job.id)),
    );

    expect(error).toMatchObject({ code: FOREIGN_KEY_VIOLATION });
  });

  it("rejects two matches with the same rank in one run", async () => {
    const { run, job } = await createRunWithJob();
    const board = await createFreshBoard();
    const otherJob = await createJob(board.id);
    await insertMatch(run.id, job.id, { rank: 1 });

    const error = await captureDatabaseError(
      insertMatch(run.id, otherJob.id, { rank: 1 }),
    );

    expect(error).toMatchObject({ code: UNIQUE_VIOLATION });
  });

  it("rejects a rank below 1", async () => {
    const { run, job } = await createRunWithJob();

    const error = await captureDatabaseError(
      insertMatch(run.id, job.id, { rank: 0 }),
    );

    expect(error).toMatchObject({ code: CHECK_VIOLATION });
  });

  it.each([-1, MAX_SCORE + 1])(
    "rejects a final score of %i",
    async (finalScore) => {
      const { run, job } = await createRunWithJob();

      const error = await captureDatabaseError(
        insertMatch(run.id, job.id, { finalScore }),
      );

      expect(error).toMatchObject({ code: CHECK_VIOLATION });
    },
  );

  it.each([0, MAX_SCORE])("accepts a final score of %i", async (finalScore) => {
    const { run, job } = await createRunWithJob();

    await insertMatch(run.id, job.id, { finalScore });

    expect(await findMatchesOf(run.id)).toHaveLength(1);
  });
});
