import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { createListSavedSearchesHandler } from "../../../lib/searches/saved-search-routes";
import { endConnection } from "../db";
import {
  NOW,
  insertMatch,
  insertRun,
  minutesFrom,
} from "../db/search-run-fixtures";
import {
  apiRequest,
  createOwnedSearch,
  failure,
  pointToLatestRun,
  routeDeps,
  savedSearchSchema,
  signedOut,
  startRouteKit,
  stopRouteKit,
  success,
  type RouteKit,
} from "./route-kit";

const listSchema = z.object({ savedSearches: z.array(savedSearchSchema) });

describe("GET /api/saved-searches", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  function list(headers: Headers) {
    return createListSavedSearchesHandler(routeDeps(kit, headers))(
      apiRequest(""),
    );
  }

  it("lists only the caller's searches, active first, then paused, then archived, newest first within a status", async () => {
    const { userA, userB } = kit.users;
    await createOwnedSearch(userA.id, {
      name: "Archived",
      status: "archived",
      createdAt: minutesFrom(NOW, -1),
    });
    await createOwnedSearch(userA.id, {
      name: "Active older",
      createdAt: minutesFrom(NOW, -30),
    });
    await createOwnedSearch(userA.id, {
      name: "Paused",
      status: "paused",
      createdAt: minutesFrom(NOW, -2),
    });
    await createOwnedSearch(userA.id, {
      name: "Active newer",
      createdAt: minutesFrom(NOW, -10),
    });
    await createOwnedSearch(userB.id, { name: "Belongs to B" });

    const { savedSearches } = await success(
      await list(userA.headers()),
      200,
      listSchema,
    );

    expect(savedSearches.map((search) => search.name)).toEqual([
      "Active newer",
      "Active older",
      "Paused",
      "Archived",
    ]);
  });

  it("shows each search's latest completed run and null when it has none", async () => {
    const { userA } = kit.users;
    const withRun = await createOwnedSearch(userA.id, {
      name: "Has a run",
      createdAt: minutesFrom(NOW, -10),
    });
    await createOwnedSearch(userA.id, {
      name: "No run yet",
      createdAt: minutesFrom(NOW, -20),
    });
    const run = await insertRun(withRun.id, {
      status: "complete",
      completedAt: NOW,
      resultCount: 1,
      partialCoverage: true,
    });
    await insertMatch(run.id, kit.jobId);
    await pointToLatestRun(withRun.id, run.id);

    const { savedSearches } = await success(
      await list(userA.headers()),
      200,
      listSchema,
    );

    expect(savedSearches[0]).toMatchObject({
      name: "Has a run",
      status: "active",
      criteriaVersion: 1,
      alertsEnabled: false,
      latestRun: {
        id: run.id,
        status: "complete",
        completedAt: NOW.toISOString(),
        resultCount: 1,
        partialCoverage: true,
      },
    });
    expect(savedSearches[1].latestRun).toBeNull();
  });

  it("returns an empty list for a person with no searches", async () => {
    await createOwnedSearch(kit.users.userA.id);

    const { savedSearches } = await success(
      await list(kit.users.userB.headers()),
      200,
      listSchema,
    );

    expect(savedSearches).toEqual([]);
  });

  it("answers 401 UNAUTHENTICATED for a signed-out visitor", async () => {
    const body = await failure(await list(signedOut()), 401);

    expect(body.error.code).toBe("UNAUTHENTICATED");
  });
});
