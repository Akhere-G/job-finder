import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createRunDetailHandler,
  createRunHandlers,
} from "../../../lib/searches/run-routes";
import { createSavedSearchHandlers } from "../../../lib/searches/saved-search-routes";
import { endConnection } from "../db";
import {
  MISSING_ID,
  findRunsOf,
  findSavedSearch,
  insertMatch,
  insertRun,
} from "../db/search-run-fixtures";
import {
  OTHER_CRITERIA_INPUT,
  apiRequest,
  createOwnedSearch,
  failure,
  limiter,
  routeDeps,
  runContext,
  searchContext,
  startRouteKit,
  stopRouteKit,
  type RouteKit,
} from "./route-kit";

const NOT_A_UUID = "not-a-uuid";

type Call = (
  kit: RouteKit,
  headers: Headers,
  searchId: string,
  runId: string,
) => Promise<Response>;

const CALLS: { name: string; call: Call }[] = [
  {
    name: "GET /api/saved-searches/:searchId",
    call: (kit, headers, searchId) =>
      createSavedSearchHandlers(routeDeps(kit, headers)).GET(
        apiRequest(`/${searchId}`),
        searchContext(searchId),
      ),
  },
  {
    name: "PATCH /api/saved-searches/:searchId (rename)",
    call: (kit, headers, searchId) =>
      createSavedSearchHandlers(routeDeps(kit, headers)).PATCH(
        apiRequest(`/${searchId}`, {
          method: "PATCH",
          body: { name: "Taken over" },
        }),
        searchContext(searchId),
      ),
  },
  {
    name: "PATCH /api/saved-searches/:searchId (criteria)",
    call: (kit, headers, searchId) =>
      createSavedSearchHandlers(routeDeps(kit, headers)).PATCH(
        apiRequest(`/${searchId}`, {
          method: "PATCH",
          body: { criteria: OTHER_CRITERIA_INPUT, expectedCriteriaVersion: 1 },
        }),
        searchContext(searchId),
      ),
  },
  {
    name: "PATCH /api/saved-searches/:searchId (status)",
    call: (kit, headers, searchId) =>
      createSavedSearchHandlers(routeDeps(kit, headers)).PATCH(
        apiRequest(`/${searchId}`, {
          method: "PATCH",
          body: { status: "archived" },
        }),
        searchContext(searchId),
      ),
  },
  {
    name: "DELETE /api/saved-searches/:searchId",
    call: (kit, headers, searchId) =>
      createSavedSearchHandlers(routeDeps(kit, headers)).DELETE(
        apiRequest(`/${searchId}`, { method: "DELETE" }),
        searchContext(searchId),
      ),
  },
  {
    name: "POST /api/saved-searches/:searchId/runs",
    call: (kit, headers, searchId) =>
      createRunHandlers({
        ...routeDeps(kit, headers),
        checkRunNowLimit: limiter().checkRunNowLimit,
      }).POST(
        apiRequest(`/${searchId}/runs`, {
          method: "POST",
          key: "isolation-key",
        }),
        searchContext(searchId),
      ),
  },
  {
    name: "GET /api/saved-searches/:searchId/runs",
    call: (kit, headers, searchId) =>
      createRunHandlers({
        ...routeDeps(kit, headers),
        checkRunNowLimit: limiter().checkRunNowLimit,
      }).GET(apiRequest(`/${searchId}/runs`), searchContext(searchId)),
  },
  {
    name: "GET /api/saved-searches/:searchId/runs/:runId",
    call: (kit, headers, searchId, runId) =>
      createRunDetailHandler(routeDeps(kit, headers))(
        apiRequest(`/${searchId}/runs/${runId}`),
        runContext(searchId, runId),
      ),
  },
];

describe("saved search and run routes isolate people", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  it.each(CALLS)(
    "answers 404 to user B for user A's search on $name and changes nothing",
    async ({ call }) => {
      const { userA, userB } = kit.users;
      const search = await createOwnedSearch(userA.id, { name: "A's search" });
      const run = await insertRun(search.id, { status: "complete" });
      await insertMatch(run.id, kit.jobId);
      const before = await findSavedSearch(search.id);

      const response = await call(kit, userB.headers(), search.id, run.id);

      const body = await failure(response, 404);
      expect(body.error.code).toBe("SEARCH_NOT_FOUND");
      expect(await findSavedSearch(search.id)).toEqual(before);
      expect(await findRunsOf(search.id)).toEqual([run]);
    },
  );

  it.each(CALLS)(
    "answers 404 for a missing search id on $name",
    async ({ call }) => {
      const response = await call(
        kit,
        kit.users.userA.headers(),
        MISSING_ID,
        MISSING_ID,
      );

      const body = await failure(response, 404);
      expect(body.error.code).toBe("SEARCH_NOT_FOUND");
    },
  );

  it.each(CALLS)(
    "answers 404 for an id that is not a UUID on $name",
    async ({ call }) => {
      const response = await call(
        kit,
        kit.users.userA.headers(),
        NOT_A_UUID,
        NOT_A_UUID,
      );

      const body = await failure(response, 404);
      expect(body.error.code).toBe("SEARCH_NOT_FOUND");
    },
  );

  it("answers 404 to user B for user A's run id under user B's own search", async () => {
    const { userA, userB } = kit.users;
    const searchA = await createOwnedSearch(userA.id);
    const runA = await insertRun(searchA.id, { status: "complete" });
    const searchB = await createOwnedSearch(userB.id);

    const response = await createRunDetailHandler(
      routeDeps(kit, userB.headers()),
    )(
      apiRequest(`/${searchB.id}/runs/${runA.id}`),
      runContext(searchB.id, runA.id),
    );

    const body = await failure(response, 404);
    expect(body.error.code).toBe("SEARCH_RUN_NOT_FOUND");
  });
});
