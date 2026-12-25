import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  applications,
  dailyMatches,
  jobInsights,
  jobMatches,
  jobs,
  matchRuns,
  notificationDeliveries,
  notifications,
  searchRuns,
} from "../../../db/schema";
import { applyRetention } from "../../../lib/retention/apply-retention";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  createDigestSearch,
  createDigestUser,
  recordNotification,
} from "../db/digest-fixtures";
import {
  createFreshBoard,
  createJob,
  insertMatch,
  insertRun,
} from "../db/search-run-fixtures";
import { pointToLatestRun } from "../searches/route-kit";

const NOW = new Date("2026-12-24T03:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const OLD = new Date(NOW.getTime() - 91 * DAY_MS);
const RECENT = new Date(NOW.getTime() - 89 * DAY_MS);
const EMBEDDING = Array.from({ length: 1024 }, () => 0.01);
const HASH = "a".repeat(64);
const accounts = accountFactories(testDb);

async function createMatchRun(userId: string, runDate: string, at: Date) {
  const [run] = await testDb
    .insert(matchRuns)
    .values({ userId, runDate, profileVersion: 1, requestedAt: at })
    .returning();
  if (!run) throw new Error("Expected a match run.");
  return run;
}

async function insertDailyMatch(
  run: { id: string; userId: string; runDate: string },
  jobId: string,
  at: Date,
) {
  await testDb.insert(dailyMatches).values({
    userId: run.userId,
    jobId,
    matchRunId: run.id,
    matchedOn: run.runDate,
    score: 72,
    verdict: "strong_match",
    scoringVersion: "rules-v3",
    createdAt: at,
  });
}

async function remainingMatchJobIds() {
  const rows = await testDb
    .select({ jobId: dailyMatches.jobId })
    .from(dailyMatches);
  return rows.map(({ jobId }) => jobId).toSorted();
}

async function remainingMatchRunIds() {
  const rows = await testDb.select({ id: matchRuns.id }).from(matchRuns);
  return rows.map(({ id }) => id).toSorted();
}

function embedded(at: Date) {
  return {
    embedding: EMBEDDING,
    embeddedInputHash: HASH,
    embeddingInputHash: HASH,
    embeddingModel: "amazon.titan-embed-text-v2:0",
    embeddedAt: at,
  };
}

async function jobRow(id: string) {
  const [row] = await testDb
    .select({
      title: jobs.title,
      description: jobs.description,
      embedded: jobs.embeddedAt,
      model: jobs.embeddingModel,
      closedAt: jobs.closedAt,
    })
    .from(jobs)
    .where(eq(jobs.id, id));
  return row;
}

async function runIds() {
  const rows = await testDb.select({ id: searchRuns.id }).from(searchRuns);
  return rows.map(({ id }) => id).toSorted();
}

describe("applyRetention", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("clears the description and embedding of jobs closed more than 90 days ago and keeps their metadata", async () => {
    const board = await createFreshBoard();
    const longClosed = await createJob(board.id, {
      title: "Old role",
      closedAt: OLD,
      ...embedded(OLD),
    });
    const recentlyClosed = await createJob(board.id, {
      closedAt: RECENT,
      ...embedded(OLD),
    });
    const open = await createJob(board.id, embedded(OLD));

    const result = await applyRetention({ db: testDb, now: () => NOW });

    expect(await jobRow(longClosed.id)).toEqual({
      title: "Old role",
      description: null,
      embedded: null,
      model: null,
      closedAt: OLD,
    });
    expect((await jobRow(recentlyClosed.id))?.description).toBe(
      "Build services.",
    );
    expect((await jobRow(recentlyClosed.id))?.embedded).toEqual(OLD);
    expect((await jobRow(open.id))?.embedded).toEqual(OLD);
    expect(result.jobsCleared).toBe(1);
  });

  it("deletes runs and matches older than 90 days except each search's latest completed run", async () => {
    const board = await createFreshBoard();
    const job = await createJob(board.id);
    const search = await createDigestSearch();
    const latestButOld = await insertRun(search.id, {
      status: "complete",
      requestedAt: OLD,
      completedAt: OLD,
    });
    await pointToLatestRun(search.id, latestButOld.id);
    await insertMatch(latestButOld.id, job.id);
    const oldRun = await insertRun(search.id, {
      status: "complete",
      requestedAt: new Date(OLD.getTime() - DAY_MS),
      completedAt: OLD,
    });
    await insertMatch(oldRun.id, job.id);
    const oldFailed = await insertRun(search.id, {
      status: "failed",
      requestedAt: OLD,
    });
    const recent = await insertRun(search.id, { requestedAt: RECENT });

    const result = await applyRetention({ db: testDb, now: () => NOW });

    expect(await runIds()).toEqual([latestButOld.id, recent.id].toSorted());
    const matches = await testDb
      .select({ runId: jobMatches.searchRunId })
      .from(jobMatches);
    expect(matches).toEqual([{ runId: latestButOld.id }]);
    expect(result.searchRunsDeleted).toBe(2);
    expect([oldRun.id, oldFailed.id]).not.toContain(latestButOld.id);
  });

  it("deletes notifications with their jobs and deliveries after 90 days and keeps newer ones", async () => {
    const board = await createFreshBoard();
    const job = await createJob(board.id);
    const user = await createDigestUser();
    const old = await recordNotification(user.id, "2026-09-20", [job.id]);
    const recent = await recordNotification(user.id, "2026-09-27", [job.id]);
    await testDb
      .update(notifications)
      .set({ createdAt: OLD })
      .where(eq(notifications.id, old.id));
    await testDb
      .update(notifications)
      .set({ createdAt: RECENT })
      .where(eq(notifications.id, recent.id));
    await testDb.insert(notificationDeliveries).values([
      { notificationId: old.id, channel: "email", status: "sent" },
      { notificationId: recent.id, channel: "email", status: "sent" },
    ]);

    const result = await applyRetention({ db: testDb, now: () => NOW });

    const remaining = await testDb
      .select({ id: notifications.id })
      .from(notifications);
    const deliveries = await testDb
      .select({ id: notificationDeliveries.notificationId })
      .from(notificationDeliveries);
    expect(remaining).toEqual([{ id: recent.id }]);
    expect(deliveries).toEqual([{ id: recent.id }]);
    expect(result.notificationsDeleted).toBe(1);
    expect((await jobRow(job.id))?.title).toBe("Backend Engineer");
  });

  it("deletes daily matches older than 90 days unless the person tracks the job, then match runs left with none", async () => {
    const board = await createFreshBoard();
    const user = await accounts.users.create();
    const [untracked, saved, dismissed, alone, recentJob] = await Promise.all([
      createJob(board.id),
      createJob(board.id),
      createJob(board.id),
      createJob(board.id),
      createJob(board.id),
    ]);
    const oldRun = await createMatchRun(user.id, "2026-09-20", OLD);
    const emptiedRun = await createMatchRun(
      user.id,
      "2026-09-19",
      new Date(OLD.getTime() - DAY_MS),
    );
    const recentRun = await createMatchRun(user.id, "2026-09-26", RECENT);
    await insertDailyMatch(oldRun, untracked.id, OLD);
    await insertDailyMatch(oldRun, saved.id, OLD);
    await insertDailyMatch(oldRun, dismissed.id, OLD);
    await insertDailyMatch(emptiedRun, alone.id, OLD);
    await insertDailyMatch(recentRun, recentJob.id, RECENT);
    await testDb.insert(applications).values([
      {
        userId: user.id,
        jobId: saved.id,
        status: "saved",
        statusChangedAt: OLD,
      },
      {
        userId: user.id,
        jobId: dismissed.id,
        reviewState: "dismissed",
        statusChangedAt: OLD,
      },
    ]);

    const result = await applyRetention({ db: testDb, now: () => NOW });

    expect(await remainingMatchJobIds()).toEqual(
      [saved.id, recentJob.id].toSorted(),
    );
    expect(await remainingMatchRunIds()).toEqual(
      [oldRun.id, recentRun.id].toSorted(),
    );
    expect(result.dailyMatchesDeleted).toBe(3);
    expect(result.matchRunsDeleted).toBe(1);
    const tracked = await testDb
      .select({ jobId: applications.jobId })
      .from(applications);
    expect(tracked).toHaveLength(2);
  });

  it("deletes the insights of jobs closed more than 90 days ago", async () => {
    const board = await createFreshBoard();
    const longClosed = await createJob(board.id, { closedAt: OLD });
    const recentlyClosed = await createJob(board.id, { closedAt: RECENT });
    await testDb.insert(jobInsights).values(
      [longClosed, recentlyClosed].map((job) => ({
        jobId: job.id,
        inputHash: HASH,
        extractor: "rules" as const,
        extractedAt: OLD,
        requirements: ["Five years of Go"],
      })),
    );

    const result = await applyRetention({ db: testDb, now: () => NOW });

    const remaining = await testDb
      .select({ jobId: jobInsights.jobId })
      .from(jobInsights);
    expect(remaining).toEqual([{ jobId: recentlyClosed.id }]);
    expect(result.jobInsightsDeleted).toBe(1);
  });
});
