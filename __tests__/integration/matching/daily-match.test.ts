import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { applications } from "../../../db/application-schema";
import { dailyMatches, matchRuns } from "../../../db/daily-match-schema";
import { employers } from "../../../db/employer-schema";
import {
  profileExperiences,
  profileProjects,
  profiles,
} from "../../../db/profile-schema";
import type { Embedder } from "../../../lib/embeddings/bedrock-embedder";
import { executeDailyMatch } from "../../../lib/matching/execute-daily-match";
import { runTodaysMatch } from "../../../lib/matching/run-todays-match";
import { DAILY_MATCH_LIMIT } from "../../../lib/matching/daily-match-limits";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  NOW,
  createFreshBoard,
  createJob,
  minutesFrom,
} from "../db/job-fixtures";

const RUN_DATE = "2026-12-21";
const NEXT_DATE = "2026-12-22";
const LEASE_MS = 60 * 1000;
const EXTRA_JOBS = 3;

let jobSequence = 0;

const accounts = accountFactories(testDb);

type Deps = Parameters<typeof executeDailyMatch>[0];

function deps(overrides: Partial<Deps> = {}): Deps {
  return { db: testDb, now: () => NOW, leaseMs: LEASE_MS, ...overrides };
}

async function createProfile(): Promise<string> {
  const user = await accounts.users.create();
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
  await testDb.insert(profileProjects).values({
    userId: user.id,
    name: "Side project",
    skills: ["Go"],
    position: 0,
  });
  return user.id;
}

async function createJobs(count: number): Promise<string[]> {
  const board = await createFreshBoard();
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const job = await createJob(board.id, {
      externalId: `daily-${jobSequence++}`,
    });
    ids.push(job.id);
  }
  return ids;
}

async function matchedJobIds(userId: string, matchedOn?: string) {
  const rows = await testDb
    .select({ jobId: dailyMatches.jobId })
    .from(dailyMatches)
    .where(
      matchedOn
        ? and(
            eq(dailyMatches.userId, userId),
            eq(dailyMatches.matchedOn, matchedOn),
          )
        : eq(dailyMatches.userId, userId),
    );
  const ids: string[] = [];
  for (const row of rows) ids.push(row.jobId);
  return ids.sort();
}

async function runsOf(userId: string) {
  return testDb.select().from(matchRuns).where(eq(matchRuns.userId, userId));
}

async function track(
  userId: string,
  jobId: string,
  change: Partial<typeof applications.$inferInsert>,
) {
  await testDb.insert(applications).values({
    userId,
    jobId,
    statusChangedAt: NOW,
    ...change,
  });
}

beforeEach(async () => {
  await emptyTables();
  await emptyAuthTables();
});

afterAll(endConnection);

describe("executeDailyMatch", () => {
  it("stores today's matches and completes the run", async () => {
    const userId = await createProfile();
    const jobIds = await createJobs(2);

    const result = await executeDailyMatch(deps(), userId, RUN_DATE);

    expect(result.status).toBe("complete");
    expect(await matchedJobIds(userId, RUN_DATE)).toEqual([...jobIds].sort());
    const [run] = await runsOf(userId);
    expect(run).toMatchObject({
      status: "complete",
      profileVersion: 1,
      resultCount: 2,
      scoringMethod: "rules",
      leaseExpiresAt: null,
    });
  });

  it("stores nothing and still completes the run when no job suits the person", async () => {
    const userId = await createProfile();
    const board = await createFreshBoard();
    await createJob(board.id, { title: "Product Designer" });

    const result = await executeDailyMatch(deps(), userId, RUN_DATE);

    expect(result.status).toBe("complete");
    expect(await matchedJobIds(userId, RUN_DATE)).toEqual([]);
    const [run] = await runsOf(userId);
    expect(run).toMatchObject({ status: "complete", resultCount: 0 });
  });

  it("leaves out jobs at employers in a sector the person avoids", async () => {
    const userId = await createProfile();
    await testDb
      .update(profiles)
      .set({ unwantedSectors: ["fintech"] })
      .where(eq(profiles.userId, userId));
    const avoidedBoard = await createFreshBoard();
    await testDb
      .update(employers)
      .set({ sector: "fintech" })
      .where(eq(employers.id, avoidedBoard.employerId));
    await createJob(avoidedBoard.id, { externalId: "avoided" });
    const [kept] = await createJobs(1);

    await executeDailyMatch(deps(), userId, RUN_DATE);

    expect(await matchedJobIds(userId, RUN_DATE)).toEqual([kept]);
  });

  it("stores at most the daily limit", async () => {
    const userId = await createProfile();
    await createJobs(DAILY_MATCH_LIMIT + EXTRA_JOBS);

    await executeDailyMatch(deps(), userId, RUN_DATE);

    expect(await matchedJobIds(userId)).toHaveLength(DAILY_MATCH_LIMIT);
  });

  it("stores nothing new when run twice for the same day", async () => {
    const userId = await createProfile();
    await createJobs(2);
    await executeDailyMatch(deps(), userId, RUN_DATE);
    const first = await matchedJobIds(userId);
    await createJobs(1);

    const again = await executeDailyMatch(deps(), userId, RUN_DATE);

    expect(again.status).toBe("complete");
    expect(await matchedJobIds(userId)).toEqual(first);
    expect(await runsOf(userId)).toHaveLength(1);
  });

  it("never matches a job twice for one person", async () => {
    const userId = await createProfile();
    const firstJobs = await createJobs(2);
    await executeDailyMatch(deps(), userId, RUN_DATE);
    const laterJobs = await createJobs(1);

    await executeDailyMatch(deps(), userId, NEXT_DATE);

    expect(await matchedJobIds(userId, NEXT_DATE)).toEqual(laterJobs);
    expect(await matchedJobIds(userId, RUN_DATE)).toEqual(
      [...firstJobs].sort(),
    );
  });

  it("skips jobs the person dismissed or applied to", async () => {
    const userId = await createProfile();
    const [dismissed, applied, open] = await createJobs(3);
    await track(userId, dismissed, { reviewState: "dismissed" });
    await track(userId, applied, { status: "applied", appliedAt: NOW });

    await executeDailyMatch(deps(), userId, RUN_DATE);

    expect(await matchedJobIds(userId)).toEqual([open]);
  });

  it("replaces today's untouched matches after a Profile edit", async () => {
    const userId = await createProfile();
    const [saved, untouched] = await createJobs(2);
    await executeDailyMatch(deps(), userId, RUN_DATE);
    await track(userId, saved, { status: "saved" });
    await testDb
      .update(profiles)
      .set({ version: 2, targetRoles: ["Data Scientist"] })
      .where(eq(profiles.userId, userId));
    await testDb.delete(profileExperiences);

    const rerun = await executeDailyMatch(deps(), userId, RUN_DATE);

    expect(rerun.status).toBe("complete");
    expect(await matchedJobIds(userId, RUN_DATE)).toEqual([saved]);
    expect(await matchedJobIds(userId)).not.toContain(untouched);
    const runs = await runsOf(userId);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.profileVersion).toBe(2);
  });

  it("leaves a run another worker holds alone", async () => {
    const userId = await createProfile();
    await createJobs(1);
    await testDb.insert(matchRuns).values({
      userId,
      runDate: RUN_DATE,
      profileVersion: 1,
      status: "running",
      leaseExpiresAt: minutesFrom(NOW, 1),
    });

    const result = await executeDailyMatch(deps(), userId, RUN_DATE);

    expect(result.status).toBe("running");
    expect(await matchedJobIds(userId)).toEqual([]);
  });

  it("takes over a run whose lease has expired", async () => {
    const userId = await createProfile();
    const jobIds = await createJobs(1);
    await testDb.insert(matchRuns).values({
      userId,
      runDate: RUN_DATE,
      profileVersion: 1,
      status: "running",
      leaseExpiresAt: minutesFrom(NOW, -1),
    });

    const result = await executeDailyMatch(deps(), userId, RUN_DATE);

    expect(result.status).toBe("complete");
    expect(await matchedJobIds(userId)).toEqual(jobIds);
  });

  it("writes nothing when its lease is lost during ranking", async () => {
    const userId = await createProfile();
    await createJobs(1);
    const stealingEmbedder: Embedder = {
      async embed() {
        await testDb
          .update(matchRuns)
          .set({ leaseExpiresAt: minutesFrom(NOW, 5) })
          .where(eq(matchRuns.userId, userId));
        throw new Error("embedding unavailable");
      },
    };

    const result = await executeDailyMatch(
      deps({ embedder: stealingEmbedder }),
      userId,
      RUN_DATE,
    );

    expect(result.status).toBe("running");
    expect(await matchedJobIds(userId)).toEqual([]);
  });

  it("does nothing for a person without a Profile", async () => {
    const user = await accounts.users.create();

    const result = await executeDailyMatch(deps(), user.id, RUN_DATE);

    expect(result).toEqual({ matchRunId: null, status: "no_profile" });
    expect(await runsOf(user.id)).toEqual([]);
  });
});

describe("runTodaysMatch", () => {
  it("runs the match for the London date of now", async () => {
    const userId = await createProfile();
    const jobIds = await createJobs(1);

    const result = await runTodaysMatch(deps(), userId);

    expect(result?.status).toBe("complete");
    expect(await matchedJobIds(userId, RUN_DATE)).toEqual(jobIds);
  });

  it("never throws when the database fails", async () => {
    const failingDb = new Proxy(testDb, {
      get(target, property) {
        if (property === "select") {
          return () => {
            throw new Error("connect failed");
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });

    await expect(
      runTodaysMatch(
        deps({ db: failingDb }),
        "00000000-0000-4000-8000-000000000999",
      ),
    ).resolves.toBeNull();
  });
});
