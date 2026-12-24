import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { applications, jobMatches } from "../../../db/schema";
import { loadSignals, markMatchSeen } from "../../../lib/signals/signals";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  createDigestSearch,
  createDigestUser,
  recordApplication,
} from "../db/digest-fixtures";
import {
  NOW,
  createFreshBoard,
  createJob,
  insertMatch,
  insertRun,
} from "../db/search-run-fixtures";
import { pointToLatestRun } from "../searches/route-kit";

const COMPLETED_AT = new Date("2026-12-21T05:30:00.000Z");
const LATER = new Date("2026-12-21T09:00:00.000Z");

async function completedRun(savedSearchId: string) {
  const run = await insertRun(savedSearchId, {
    status: "complete",
    requestedAt: COMPLETED_AT,
    completedAt: COMPLETED_AT,
  });
  await pointToLatestRun(savedSearchId, run.id);
  return run;
}

async function seenAtOf(match: { searchRunId: string; jobId: string }) {
  const [row] = await testDb
    .select({ seenAt: jobMatches.seenAt })
    .from(jobMatches)
    .where(
      and(
        eq(jobMatches.searchRunId, match.searchRunId),
        eq(jobMatches.jobId, match.jobId),
      ),
    );
  return row?.seenAt ?? null;
}

describe("signals", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("lists the latest completed results of each active search without closed or dismissed jobs", async () => {
    const user = await createDigestUser();
    const search = await createDigestSearch({
      userId: user.id,
      name: "Backend",
    });
    const paused = await createDigestSearch({
      userId: user.id,
      status: "paused",
    });
    const board = await createFreshBoard();
    const open = await createJob(board.id, { title: "Platform Engineer" });
    const closed = await createJob(board.id, { closedAt: NOW });
    const dismissed = await createJob(board.id);
    const applied = await createJob(board.id, { title: "API Engineer" });
    await recordApplication(user.id, dismissed.id, {
      reviewState: "dismissed",
    });
    await recordApplication(user.id, applied.id, { status: "applied" });

    const run = await completedRun(search.id);
    const openMatch = await insertMatch(run.id, open.id, { rank: 1 });
    await insertMatch(run.id, closed.id, { rank: 2 });
    await insertMatch(run.id, dismissed.id, { rank: 3 });
    const appliedMatch = await insertMatch(run.id, applied.id, {
      rank: 4,
      seenAt: LATER,
    });
    const pausedRun = await completedRun(paused.id);
    await insertMatch(pausedRun.id, open.id);
    await insertRun(search.id, { status: "failed", requestedAt: LATER });

    const signals = await loadSignals(testDb, user.id);

    expect(signals).toHaveLength(1);
    expect(signals[0]).toMatchObject({
      savedSearchId: search.id,
      name: "Backend",
      completedAt: COMPLETED_AT,
      newestRunStatus: "failed",
    });
    expect(signals[0].matches).toEqual([
      expect.objectContaining({
        searchRunId: openMatch.searchRunId,
        jobId: open.id,
        title: "Platform Engineer",
        applyUrl: expect.stringMatching(/^https:\/\//),
        isNew: true,
      }),
      expect.objectContaining({
        jobId: appliedMatch.jobId,
        title: "API Engineer",
        isNew: false,
      }),
    ]);
  });

  it("shows an active search that has no completed run yet with no matches", async () => {
    const user = await createDigestUser();
    const search = await createDigestSearch({ userId: user.id });
    await insertRun(search.id, { status: "pending" });

    const [signal] = await loadSignals(testDb, user.id);

    expect(signal).toMatchObject({
      savedSearchId: search.id,
      completedAt: null,
      newestRunStatus: "pending",
      matches: [],
    });
  });

  it("marks only the owner's match as seen, once, without creating an application", async () => {
    const owner = await createDigestUser();
    const other = await createDigestUser();
    const search = await createDigestSearch({ userId: owner.id });
    const board = await createFreshBoard();
    const job = await createJob(board.id);
    const run = await completedRun(search.id);
    const match = await insertMatch(run.id, job.id);

    const key = { searchRunId: match.searchRunId, jobId: match.jobId };

    expect(await markMatchSeen(testDb, other.id, key, NOW)).toBe(false);
    expect(await seenAtOf(key)).toBeNull();

    expect(await markMatchSeen(testDb, owner.id, key, NOW)).toBe(true);
    expect(await markMatchSeen(testDb, owner.id, key, LATER)).toBe(true);
    expect(await seenAtOf(key)).toEqual(NOW);
    expect(
      await markMatchSeen(
        testDb,
        owner.id,
        { searchRunId: "not-a-uuid", jobId: job.id },
        NOW,
      ),
    ).toBe(false);

    expect(await testDb.select().from(applications)).toEqual([]);
  });
});
