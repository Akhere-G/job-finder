import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { users } from "../../../db/auth-schema";
import { dailyMatches, matchRuns } from "../../../db/daily-match-schema";
import { profileExperiences, profiles } from "../../../db/profile-schema";
import {
  DailyMatchFailedError,
  DailyMatchInProgressError,
  runDailyMatch,
} from "../../../lib/workflow/run-daily-match";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  NOW,
  createFreshBoard,
  createJob,
  minutesFrom,
} from "../db/search-run-fixtures";

const RUN_DATE = "2026-12-21";

const accounts = accountFactories(testDb);

function deps() {
  return { db: testDb, now: () => NOW };
}

async function createProfile(
  overrides: Partial<typeof users.$inferInsert> = {},
): Promise<string> {
  const user = await accounts.users.create(overrides);
  if (!user.id) throw new Error("User was not created");
  await testDb.insert(profiles).values({
    userId: user.id,
    targetRoles: ["Backend Engineer"],
    workModes: ["remote", "hybrid"],
    summary: "Backend engineer building APIs.",
  });
  await testDb.insert(profileExperiences).values({
    userId: user.id,
    title: "Backend Engineer",
    description: "Built services.",
    startMonth: "2023-01-01",
    isCurrent: true,
    skills: ["TypeScript"],
    position: 0,
  });
  return user.id;
}

beforeEach(async () => {
  await emptyTables();
  await emptyAuthTables();
});

afterAll(endConnection);

describe("runDailyMatch", () => {
  it("runs today's match for the person and returns only IDs and the status", async () => {
    const userId = await createProfile();
    const board = await createFreshBoard();
    const job = await createJob(board.id, { externalId: "workflow-match" });

    const result = await runDailyMatch(deps(), { userId, runDate: RUN_DATE });

    const [run] = await testDb
      .select()
      .from(matchRuns)
      .where(eq(matchRuns.userId, userId));
    expect(result).toEqual({
      matchRunId: run.id,
      status: "complete",
      notificationEligible: false,
    });
    const matches = await testDb
      .select({ jobId: dailyMatches.jobId, matchedOn: dailyMatches.matchedOn })
      .from(dailyMatches)
      .where(eq(dailyMatches.userId, userId));
    expect(matches).toEqual([{ jobId: job.id, matchedOn: RUN_DATE }]);
  });

  it("marks the match eligible for a digest only when daily emails are on and the email is verified", async () => {
    const eligible = await createProfile({
      emailDigestsEnabled: true,
      emailVerified: true,
    });
    const unverified = await createProfile({
      emailDigestsEnabled: true,
      emailVerified: false,
    });

    const yes = await runDailyMatch(deps(), {
      userId: eligible,
      runDate: RUN_DATE,
    });
    const no = await runDailyMatch(deps(), {
      userId: unverified,
      runDate: RUN_DATE,
    });

    expect(yes.notificationEligible).toBe(true);
    expect(no.notificationEligible).toBe(false);
  });

  it("skips a person whose Profile was deleted since the run was prepared", async () => {
    const user = await accounts.users.create();

    const result = await runDailyMatch(deps(), {
      userId: user.id,
      runDate: RUN_DATE,
    });

    expect(result).toEqual({
      matchRunId: null,
      status: "no_profile",
      notificationEligible: false,
    });
  });

  it("rejects with DailyMatchInProgressError while another invocation holds the lease", async () => {
    const userId = await createProfile();
    await testDb.insert(matchRuns).values({
      userId,
      runDate: RUN_DATE,
      status: "running",
      profileVersion: 1,
      leaseExpiresAt: minutesFrom(NOW, 1),
      requestedAt: NOW,
    });

    await expect(
      runDailyMatch(deps(), { userId, runDate: RUN_DATE }),
    ).rejects.toBeInstanceOf(DailyMatchInProgressError);
  });

  it("rejects with DailyMatchFailedError when the match fails, so Step Functions retries it", async () => {
    const userId = await createProfile();
    const failingDb = new Proxy(testDb, {
      get(target, property, receiver) {
        if (property === "transaction") {
          return () => Promise.reject(new Error("database went away"));
        }
        return Reflect.get(target, property, receiver);
      },
    });

    await expect(
      runDailyMatch(
        { db: failingDb, now: () => NOW },
        { userId, runDate: RUN_DATE },
      ),
    ).rejects.toBeInstanceOf(DailyMatchFailedError);
  });

  it.each([
    ["a missing user ID", { runDate: RUN_DATE }],
    ["a user ID that is not a UUID", { userId: "abc", runDate: RUN_DATE }],
    [
      "a run date that does not exist",
      { userId: "7b2e1d7f-4a1b-4e4f-8b66-9e4c1e2d8b02", runDate: "2026-02-30" },
    ],
  ])("rejects input with %s", async (_name, input) => {
    await expect(runDailyMatch(deps(), input)).rejects.toThrow();
  });
});
