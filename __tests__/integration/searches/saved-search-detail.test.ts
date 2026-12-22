import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { savedSearches } from "../../../db/schema";
import {
  loadRunDetail,
  loadSavedSearchDetail,
} from "../../../lib/searches/saved-search-detail";
import { createAuthHarness } from "../auth/auth-harness";
import {
  createSignedInUsers,
  type SignedInUsers,
} from "../auth/signed-in-users";
import { emptyTables, endConnection, testDb } from "../db";
import {
  MISSING_ID,
  NOW,
  createFreshBoard,
  createJob,
  createSavedSearch,
  insertMatch,
  insertRun,
  minutesFrom,
} from "../db/search-run-fixtures";

async function pointLatestAt(searchId: string, runId: string) {
  await testDb
    .update(savedSearches)
    .set({ latestSearchRunId: runId })
    .where(eq(savedSearches.id, searchId));
}

describe("saved search pages' data", () => {
  let users: SignedInUsers;

  beforeEach(async () => {
    await emptyTables();
    users = await createSignedInUsers(await createAuthHarness());
  });

  afterAll(endConnection);

  describe("loadSavedSearchDetail", () => {
    it("returns the latest complete run's ranked results and the history newest first", async () => {
      const board = await createFreshBoard();
      const first = await createJob(board.id, { title: "Platform Engineer" });
      const second = await createJob(board.id, { title: "Backend Engineer" });
      const search = await createSavedSearch({ userId: users.userA.id });
      const older = await insertRun(search.id, {
        status: "complete",
        requestedAt: minutesFrom(NOW, -60),
      });
      const latest = await insertRun(search.id, {
        status: "complete",
        completedAt: NOW,
        resultCount: 2,
      });
      await insertMatch(latest.id, second.id, { rank: 2 });
      await insertMatch(latest.id, first.id, { rank: 1 });
      await pointLatestAt(search.id, latest.id);

      const detail = await loadSavedSearchDetail(
        testDb,
        users.userA.id,
        search.id,
      );

      expect(detail?.resultsRun?.id).toBe(latest.id);
      expect(detail?.results.map((result) => result.title)).toEqual([
        "Platform Engineer",
        "Backend Engineer",
      ]);
      expect(
        detail?.history.map(({ run, isLatest }) => [run.id, isLatest]),
      ).toEqual([
        [latest.id, true],
        [older.id, false],
      ]);
    });

    it("keeps the earlier results and reports the newer run that has not completed", async () => {
      const board = await createFreshBoard();
      const job = await createJob(board.id);
      const search = await createSavedSearch({ userId: users.userA.id });
      const complete = await insertRun(search.id, { status: "complete" });
      await insertMatch(complete.id, job.id);
      await pointLatestAt(search.id, complete.id);
      const running = await insertRun(search.id, {
        status: "running",
        requestedAt: minutesFrom(NOW, 5),
      });

      const detail = await loadSavedSearchDetail(
        testDb,
        users.userA.id,
        search.id,
      );

      expect(detail?.resultsRun?.id).toBe(complete.id);
      expect(detail?.results).toHaveLength(1);
      expect(detail?.newestRun?.id).toBe(running.id);
    });

    it("returns a search that has never completed with no results", async () => {
      const search = await createSavedSearch({ userId: users.userA.id });
      const pending = await insertRun(search.id, { status: "pending" });

      const detail = await loadSavedSearchDetail(
        testDb,
        users.userA.id,
        search.id,
      );

      expect(detail).toMatchObject({ resultsRun: null, results: [] });
      expect(detail?.newestRun?.id).toBe(pending.id);
    });

    it("includes the caller's own application state and whether the job closed", async () => {
      const board = await createFreshBoard();
      const job = await createJob(board.id, { closedAt: NOW });
      const search = await createSavedSearch({ userId: users.userA.id });
      const run = await insertRun(search.id, { status: "complete" });
      await insertMatch(run.id, job.id);
      await pointLatestAt(search.id, run.id);

      const detail = await loadSavedSearchDetail(
        testDb,
        users.userA.id,
        search.id,
      );

      expect(detail?.results[0]).toMatchObject({
        jobClosed: true,
        application: null,
      });
    });

    it("returns null for another user's search, an unknown ID and a malformed ID", async () => {
      const search = await createSavedSearch({ userId: users.userA.id });

      expect(
        await loadSavedSearchDetail(testDb, users.userB.id, search.id),
      ).toBeNull();
      expect(
        await loadSavedSearchDetail(testDb, users.userA.id, MISSING_ID),
      ).toBeNull();
      expect(
        await loadSavedSearchDetail(testDb, users.userA.id, "not-a-uuid"),
      ).toBeNull();
    });
  });

  describe("loadRunDetail", () => {
    it("returns an older run with its criteria snapshot and stored results", async () => {
      const board = await createFreshBoard();
      const job = await createJob(board.id);
      const search = await createSavedSearch({ userId: users.userA.id });
      const run = await insertRun(search.id, { status: "complete" });
      await insertMatch(run.id, job.id);

      const detail = await loadRunDetail(
        testDb,
        users.userA.id,
        search.id,
        run.id,
      );

      expect(detail?.savedSearch.id).toBe(search.id);
      expect(detail?.run.criteriaSnapshot).toEqual(run.criteriaSnapshot);
      expect(detail?.results).toHaveLength(1);
    });

    it("returns no results for a failed or superseded run", async () => {
      const search = await createSavedSearch({ userId: users.userA.id });
      const superseded = await insertRun(search.id, { status: "superseded" });

      const detail = await loadRunDetail(
        testDb,
        users.userA.id,
        search.id,
        superseded.id,
      );

      expect(detail?.run.status).toBe("superseded");
      expect(detail?.results).toEqual([]);
    });

    it("returns null for another user's search, another search's run and malformed IDs", async () => {
      const search = await createSavedSearch({ userId: users.userA.id });
      const other = await createSavedSearch({ userId: users.userA.id });
      const run = await insertRun(search.id, { status: "complete" });

      expect(
        await loadRunDetail(testDb, users.userB.id, search.id, run.id),
      ).toBeNull();
      expect(
        await loadRunDetail(testDb, users.userA.id, other.id, run.id),
      ).toBeNull();
      expect(
        await loadRunDetail(testDb, users.userA.id, search.id, "not-a-uuid"),
      ).toBeNull();
    });
  });
});
