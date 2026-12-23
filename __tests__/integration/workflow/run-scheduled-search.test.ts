import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { savedSearches } from "../../../db/saved-search-schema";
import { searchRuns } from "../../../db/search-run-schema";
import type { BoardSnapshot, JobApi } from "../../../lib/ats/job-api";
import type { BoardAdapters } from "../../../lib/jobs/refresh-board";
import { SavedSearchNotFoundError } from "../../../lib/matching/create-search-run";
import {
  SearchRunInProgressError,
  runScheduledSearch,
} from "../../../lib/workflow/run-scheduled-search";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  NOW,
  createFreshBoard,
  createJob,
  createSavedSearch,
  createStaleBoard,
  findMatchesOf,
  findRun,
  findRunsOf,
  findSavedSearch,
  insertRun,
  minutesFrom,
} from "../db/search-run-fixtures";

const RUN_DATE = "2026-12-21";
const NEXT_RUN_DATE = "2026-12-22";
const LEASE_REMAINING_MINUTES = 1;
const PAST_LEASE_MINUTES = 2;
const UNKNOWN_SAVED_SEARCH_ID = "11111111-1111-4111-8111-111111111111";
const INVALID_CRITERIA = { unknownField: true };

class UnusedAdapter implements JobApi {
  calls = 0;

  async fetchBoard(): Promise<BoardSnapshot> {
    this.calls += 1;
    return { complete: true, jobs: [] };
  }
}

function depsFor(adapter: JobApi, now: () => Date = () => NOW) {
  const adapters: BoardAdapters = {
    greenhouse: adapter,
    lever: adapter,
    ashby: adapter,
  };
  return { db: testDb, adapters, now };
}

function runIdOf(result: { searchRunId: string | null }): string {
  if (!result.searchRunId) throw new Error("No run was created");
  return result.searchRunId;
}

async function searchWithJobs(
  overrides: Partial<typeof savedSearches.$inferInsert> = {},
) {
  const board = await createFreshBoard();
  await createJob(board.id);
  return createSavedSearch(overrides);
}

describe("runScheduledSearch", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("creates one scheduled run for the run date, executes it and reports it eligible for notification", async () => {
    const savedSearch = await searchWithJobs({ alertsEnabled: true });

    const result = await runScheduledSearch(depsFor(new UnusedAdapter()), {
      savedSearchId: savedSearch.id,
      runDate: RUN_DATE,
    });

    const runs = await findRunsOf(savedSearch.id);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      trigger: "scheduled",
      idempotencyKey: `scheduled:${savedSearch.id}:${RUN_DATE}`,
      runDate: RUN_DATE,
      status: "complete",
    });
    expect(result).toEqual({
      searchRunId: runs[0].id,
      status: "complete",
      notificationEligible: true,
    });
    expect(await findMatchesOf(runs[0].id)).toHaveLength(1);
    expect(await findSavedSearch(savedSearch.id)).toMatchObject({
      latestSearchRunId: runs[0].id,
    });
  });

  it("returns the same run and leaves it untouched when the same item runs twice", async () => {
    const savedSearch = await searchWithJobs({ alertsEnabled: true });
    const input = { savedSearchId: savedSearch.id, runDate: RUN_DATE };

    const first = await runScheduledSearch(depsFor(new UnusedAdapter()), input);
    const storedAfterFirst = await findRun(runIdOf(first));
    const second = await runScheduledSearch(
      depsFor(new UnusedAdapter()),
      input,
    );

    expect(second).toEqual(first);
    expect(await findRunsOf(savedSearch.id)).toHaveLength(1);
    expect(await findRun(runIdOf(first))).toEqual(storedAfterFirst);
    expect(await findMatchesOf(runIdOf(first))).toHaveLength(1);
  });

  it("creates a separate run for another run date", async () => {
    const savedSearch = await searchWithJobs();

    const first = await runScheduledSearch(depsFor(new UnusedAdapter()), {
      savedSearchId: savedSearch.id,
      runDate: RUN_DATE,
    });
    const next = await runScheduledSearch(depsFor(new UnusedAdapter()), {
      savedSearchId: savedSearch.id,
      runDate: NEXT_RUN_DATE,
    });

    expect(next.searchRunId).not.toBe(first.searchRunId);
    expect(await findRunsOf(savedSearch.id)).toHaveLength(2);
  });

  it("does not fetch a stale board, completes and still reports partial coverage", async () => {
    const staleBoard = await createStaleBoard();
    await createJob(staleBoard.id);
    const savedSearch = await createSavedSearch();
    const adapter = new UnusedAdapter();

    const result = await runScheduledSearch(depsFor(adapter), {
      savedSearchId: savedSearch.id,
      runDate: RUN_DATE,
    });

    expect(adapter.calls).toBe(0);
    expect(result.status).toBe("complete");
    expect(await findRun(runIdOf(result))).toMatchObject({
      status: "complete",
      partialCoverage: true,
    });
  });

  it("rejects with SearchRunInProgressError while another invocation holds the run lease, then completes the same run once the lease has expired", async () => {
    const savedSearch = await searchWithJobs({ alertsEnabled: true });
    const inProgress = await insertRun(savedSearch.id, {
      trigger: "scheduled",
      runDate: RUN_DATE,
      idempotencyKey: `scheduled:${savedSearch.id}:${RUN_DATE}`,
      status: "running",
      startedAt: NOW,
      leaseExpiresAt: minutesFrom(NOW, LEASE_REMAINING_MINUTES),
    });
    const input = { savedSearchId: savedSearch.id, runDate: RUN_DATE };

    await expect(
      runScheduledSearch(depsFor(new UnusedAdapter()), input),
    ).rejects.toBeInstanceOf(SearchRunInProgressError);
    expect(await findRun(inProgress.id)).toMatchObject({
      status: "running",
      leaseExpiresAt: inProgress.leaseExpiresAt,
    });

    const afterLease = await runScheduledSearch(
      depsFor(new UnusedAdapter(), () => minutesFrom(NOW, PAST_LEASE_MINUTES)),
      input,
    );

    expect(afterLease).toEqual({
      searchRunId: inProgress.id,
      status: "complete",
      notificationEligible: true,
    });
    expect(await findRunsOf(savedSearch.id)).toHaveLength(1);
  });

  it("is not eligible for notification when alerts are off", async () => {
    const savedSearch = await searchWithJobs({ alertsEnabled: false });

    const result = await runScheduledSearch(depsFor(new UnusedAdapter()), {
      savedSearchId: savedSearch.id,
      runDate: RUN_DATE,
    });

    expect(result).toMatchObject({
      status: "complete",
      notificationEligible: false,
    });
  });

  it("is not eligible for notification when the run fails", async () => {
    const savedSearch = await createSavedSearch({
      alertsEnabled: true,
      criteria: INVALID_CRITERIA,
    });

    const result = await runScheduledSearch(depsFor(new UnusedAdapter()), {
      savedSearchId: savedSearch.id,
      runDate: RUN_DATE,
    });

    expect(result).toEqual({
      searchRunId: expect.any(String),
      status: "failed",
      notificationEligible: false,
    });
  });

  it.each(["paused", "archived"] as const)(
    "skips a %s saved search without creating a run",
    async (status) => {
      const savedSearch = await createSavedSearch({
        status,
        alertsEnabled: true,
      });

      const result = await runScheduledSearch(depsFor(new UnusedAdapter()), {
        savedSearchId: savedSearch.id,
        runDate: RUN_DATE,
      });

      expect(result).toEqual({
        searchRunId: null,
        status: "skipped",
        notificationEligible: false,
      });
      expect(await findRunsOf(savedSearch.id)).toEqual([]);
    },
  );

  it("throws for a saved search that does not exist", async () => {
    await expect(
      runScheduledSearch(depsFor(new UnusedAdapter()), {
        savedSearchId: UNKNOWN_SAVED_SEARCH_ID,
        runDate: RUN_DATE,
      }),
    ).rejects.toBeInstanceOf(SavedSearchNotFoundError);
  });

  it.each([
    ["no input", undefined],
    [
      "a saved search id that is not a UUID",
      { savedSearchId: "search-1", runDate: RUN_DATE },
    ],
    [
      "a SQL injection string as the saved search id",
      { savedSearchId: "'; DROP TABLE saved_searches;--", runDate: RUN_DATE },
    ],
    [
      "a run date that is not a calendar date",
      { savedSearchId: UNKNOWN_SAVED_SEARCH_ID, runDate: "2026-02-30" },
    ],
    ["a missing run date", { savedSearchId: UNKNOWN_SAVED_SEARCH_ID }],
  ])("rejects %s without creating a run", async (_description, input) => {
    await expect(
      runScheduledSearch(depsFor(new UnusedAdapter()), input),
    ).rejects.toThrow();

    expect(await testDb.select().from(searchRuns)).toEqual([]);
  });

  it("leaves the saved search row as it was", async () => {
    const savedSearch = await searchWithJobs({ alertsEnabled: true });

    await runScheduledSearch(depsFor(new UnusedAdapter()), {
      savedSearchId: savedSearch.id,
      runDate: RUN_DATE,
    });

    const [stored] = await testDb
      .select()
      .from(savedSearches)
      .where(eq(savedSearches.id, savedSearch.id));
    expect(stored).toMatchObject({
      status: "active",
      alertsEnabled: true,
      criteriaVersion: 1,
    });
  });
});
