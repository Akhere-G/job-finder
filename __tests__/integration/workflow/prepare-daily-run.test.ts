import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { profiles } from "../../../db/profile-schema";
import { prepareDailyRun } from "../../../lib/workflow/prepare-daily-run";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import { testFactories } from "../db/factories";

const factory = testFactories(testDb);
const accounts = accountFactories(testDb);

const NOW = new Date("2026-12-22T05:00:00.000Z");
const RUN_DATE = "2026-12-22";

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
    expect(Object.keys(result).sort()).toEqual([
      "boardIdsByProvider",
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
    });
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
