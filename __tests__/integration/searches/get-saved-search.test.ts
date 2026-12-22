import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getOwnedSavedSearch } from "../../../lib/searches/get-saved-search";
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

describe("getOwnedSavedSearch", () => {
  let users: SignedInUsers;

  beforeEach(async () => {
    await emptyTables();
    users = await createSignedInUsers(await createAuthHarness());
  });

  afterAll(endConnection);

  it("returns the name, the latest run and its ranked matches to the owner", async () => {
    const board = await createFreshBoard();
    const first = await createJob(board.id, { title: "Platform Engineer" });
    const second = await createJob(board.id, { title: "Backend Engineer" });
    const search = await createSavedSearch({
      userId: users.userA.id,
      name: "My search",
    });
    const run = await insertRun(search.id, {
      status: "complete",
      completedAt: NOW,
    });
    await insertMatch(run.id, second.id, { rank: 2 });
    await insertMatch(run.id, first.id, { rank: 1 });

    const view = await getOwnedSavedSearch(testDb, users.userA.id, search.id);

    expect(view?.name).toBe("My search");
    expect(view?.latestRun?.status).toBe("complete");
    expect(view?.matches.map((match) => match.title)).toEqual([
      "Platform Engineer",
      "Backend Engineer",
    ]);
  });

  it("shows the most recent run's status without matches when it has not completed", async () => {
    const board = await createFreshBoard();
    const job = await createJob(board.id);
    const search = await createSavedSearch({ userId: users.userA.id });
    const complete = await insertRun(search.id, { status: "complete" });
    await insertMatch(complete.id, job.id);
    await insertRun(search.id, {
      status: "failed",
      errorCode: "matching_failed",
      requestedAt: minutesFrom(NOW, 5),
    });

    const view = await getOwnedSavedSearch(testDb, users.userA.id, search.id);

    expect(view?.latestRun?.status).toBe("failed");
    expect(view?.matches).toEqual([]);
  });

  it("returns a search with no runs", async () => {
    const search = await createSavedSearch({ userId: users.userA.id });

    const view = await getOwnedSavedSearch(testDb, users.userA.id, search.id);

    expect(view).toMatchObject({ latestRun: null, matches: [] });
  });

  it("returns null for another user's search and for an unknown ID", async () => {
    const search = await createSavedSearch({ userId: users.userA.id });

    expect(
      await getOwnedSavedSearch(testDb, users.userB.id, search.id),
    ).toBeNull();
    expect(
      await getOwnedSavedSearch(testDb, users.userA.id, MISSING_ID),
    ).toBeNull();
  });
});
