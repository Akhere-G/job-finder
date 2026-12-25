import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { profiles } from "../../../db/profile-schema";
import { searchRuns } from "../../../db/search-run-schema";
import { prepareDailyRun } from "../../../lib/workflow/prepare-daily-run";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import { testFactories } from "../db/factories";
import {
  createSavedSearch,
  findRun,
  insertRun,
  minutesFrom,
} from "../db/search-run-fixtures";

const factory = testFactories(testDb);
const accounts = accountFactories(testDb);

const NOW = new Date("2026-12-22T05:00:00.000Z");
const RUN_DATE = "2026-12-22";
const DISPATCH_TIMEOUT_MINUTES = 60;
const LEASE_MINUTES = 5;

function deps() {
  return { db: testDb, now: () => NOW };
}

function sorted(ids: string[]): string[] {
  return [...ids].sort();
}

async function createBoardOf(
  provider: "greenhouse" | "lever" | "ashby",
  overrides: Parameters<typeof factory.employerBoards.create>[0] = {},
) {
  const created = await factory.employerBoards.create({
    provider,
    ...overrides,
  });
  if (!created.id) throw new Error("Board was not created");
  return created.id;
}

async function insertPendingOnDemand(
  savedSearchId: string,
  minutesBeforeNow: number,
  overrides: Partial<typeof searchRuns.$inferInsert> = {},
) {
  return insertRun(savedSearchId, {
    trigger: "on_demand",
    status: "pending",
    requestedAt: minutesFrom(NOW, -minutesBeforeNow),
    ...overrides,
  });
}

async function createUserWithProfile(): Promise<string> {
  const user = await accounts.users.create();
  await testDb.insert(profiles).values({
    userId: user.id,
    targetRoles: ["Backend Engineer"],
  });
  return user.id;
}

describe("prepareDailyRun", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("returns the IDs of active boards grouped by provider and of every person with a Profile", async () => {
    const greenhouseBoards = [
      await createBoardOf("greenhouse"),
      await createBoardOf("greenhouse"),
    ];
    const ashbyBoard = await createBoardOf("ashby");
    await createBoardOf("lever", { active: false, disabledReason: "retired" });
    await createBoardOf("ashby", { active: false });
    const profileUsers = [
      await createUserWithProfile(),
      await createUserWithProfile(),
    ];
    await accounts.users.create();

    const result = await prepareDailyRun(deps(), { runDate: RUN_DATE });

    expect(result.runDate).toBe(RUN_DATE);
    expect(sorted(result.boardIdsByProvider.greenhouse)).toEqual(
      sorted(greenhouseBoards),
    );
    expect(result.boardIdsByProvider.lever).toEqual([]);
    expect(result.boardIdsByProvider.ashby).toEqual([ashbyBoard]);
    expect(result.userIds).toEqual(sorted(profileUsers));
    expect(result.failedOnDemandRuns).toBe(0);
    expect(Object.keys(result).sort()).toEqual([
      "boardIdsByProvider",
      "failedOnDemandRuns",
      "runDate",
      "userIds",
    ]);
  });

  it("returns empty lists when there is nothing to run", async () => {
    const result = await prepareDailyRun(deps(), { runDate: RUN_DATE });

    expect(result).toEqual({
      runDate: RUN_DATE,
      boardIdsByProvider: { greenhouse: [], lever: [], ashby: [] },
      userIds: [],
      failedOnDemandRuns: 0,
    });
  });

  it("fails only on-demand runs that have been pending for more than an hour and clears their lease", async () => {
    const savedSearch = await createSavedSearch();
    const stale = await insertPendingOnDemand(
      savedSearch.id,
      DISPATCH_TIMEOUT_MINUTES + 1,
      { leaseExpiresAt: minutesFrom(NOW, LEASE_MINUTES) },
    );
    const exactlyAnHour = await insertPendingOnDemand(
      savedSearch.id,
      DISPATCH_TIMEOUT_MINUTES,
    );
    const young = await insertPendingOnDemand(savedSearch.id, 30);
    const staleScheduled = await insertPendingOnDemand(
      savedSearch.id,
      DISPATCH_TIMEOUT_MINUTES + 1,
      { trigger: "scheduled", runDate: RUN_DATE },
    );
    const staleCreated = await insertPendingOnDemand(
      savedSearch.id,
      DISPATCH_TIMEOUT_MINUTES + 1,
      { trigger: "created" },
    );
    const staleRunning = await insertPendingOnDemand(
      savedSearch.id,
      DISPATCH_TIMEOUT_MINUTES + 1,
      { status: "running", startedAt: minutesFrom(NOW, -90) },
    );
    const staleComplete = await insertPendingOnDemand(
      savedSearch.id,
      DISPATCH_TIMEOUT_MINUTES + 1,
      { status: "complete", completedAt: minutesFrom(NOW, -80) },
    );
    const untouched = [
      exactlyAnHour,
      young,
      staleScheduled,
      staleCreated,
      staleRunning,
      staleComplete,
    ];
    const before = await Promise.all(untouched.map((run) => findRun(run.id)));

    const result = await prepareDailyRun(deps(), { runDate: RUN_DATE });

    expect(result.failedOnDemandRuns).toBe(1);
    expect(await findRun(stale.id)).toMatchObject({
      status: "failed",
      errorCode: "dispatch_timeout",
      completedAt: NOW,
      leaseExpiresAt: null,
    });
    expect(await Promise.all(untouched.map((run) => findRun(run.id)))).toEqual(
      before,
    );
  });

  it("changes nothing and reports no failed runs when it runs a second time", async () => {
    const savedSearch = await createSavedSearch();
    const stale = await insertPendingOnDemand(
      savedSearch.id,
      DISPATCH_TIMEOUT_MINUTES + 30,
    );
    await createBoardOf("lever");

    const first = await prepareDailyRun(deps(), { runDate: RUN_DATE });
    const afterFirst = await findRun(stale.id);
    const second = await prepareDailyRun(deps(), { runDate: RUN_DATE });

    expect(first.failedOnDemandRuns).toBe(1);
    expect(second).toEqual({ ...first, failedOnDemandRuns: 0 });
    expect(await findRun(stale.id)).toEqual(afterFirst);
  });

  it.each([
    ["a missing run date", {}],
    ["a date that does not exist", { runDate: "2026-02-30" }],
    ["a date with a time", { runDate: "2026-12-22T05:00:00Z" }],
    ["a non-string run date", { runDate: 20261222 }],
  ])("rejects input with %s", async (_name, input) => {
    await expect(prepareDailyRun(deps(), input)).rejects.toThrow();
  });
});
