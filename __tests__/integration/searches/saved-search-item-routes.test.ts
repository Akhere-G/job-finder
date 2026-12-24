import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { savedSearches } from "../../../db/saved-search-schema";
import { canonicaliseCriteria } from "../../../lib/domain/canonicalise-criteria";
import { executeSearchRun } from "../../../lib/matching/execute-search-run";
import { createSavedSearchHandlers } from "../../../lib/searches/saved-search-routes";
import { endConnection, testDb } from "../db";
import {
  CRITERIA,
  NOW,
  findMatchesOf,
  findRunsOf,
  findSavedSearch,
  insertMatch,
  insertRun,
} from "../db/search-run-fixtures";
import {
  OTHER_CRITERIA_INPUT,
  SEARCH_CRITERIA_INPUT,
  apiRequest,
  createOwnedSearch,
  failure,
  routeDeps,
  runSummarySchema,
  savedSearchSchema,
  searchContext,
  signedOut,
  startRouteKit,
  stopRouteKit,
  success,
  type RouteKit,
} from "./route-kit";

const OTHER_NAME = "Data roles in London";
const MAX_BODY_BYTES = 8 * 1024;

const oneSearchSchema = z.object({ savedSearch: savedSearchSchema });
const patchedSchema = z.object({
  savedSearch: savedSearchSchema,
  searchRun: runSummarySchema.nullable(),
});
const deletedSchema = z.object({ id: z.uuid() });

describe("/api/saved-searches/:searchId", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  function handlers(headers: Headers = kit.users.userA.headers()) {
    return createSavedSearchHandlers(routeDeps(kit, headers));
  }

  function patch(
    searchId: string,
    body: unknown,
    options: { headers?: Headers; origin?: string; rawBody?: string } = {},
  ) {
    const { headers, origin, rawBody } = options;
    return handlers(headers).PATCH(
      apiRequest(`/${searchId}`, { method: "PATCH", body, rawBody, origin }),
      searchContext(searchId),
    );
  }

  describe("GET", () => {
    it("returns the owner's search with its latest run", async () => {
      const search = await createOwnedSearch(kit.users.userA.id, {
        name: "My search",
      });

      const { savedSearch } = await success(
        await handlers().GET(
          apiRequest(`/${search.id}`),
          searchContext(search.id),
        ),
        200,
        oneSearchSchema,
      );

      expect(savedSearch).toMatchObject({
        id: search.id,
        name: "My search",
        status: "active",
        criteria: CRITERIA,
        criteriaVersion: 1,
        latestRun: null,
      });
    });

    it("answers 401 UNAUTHENTICATED for a signed-out visitor", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const body = await failure(
        await handlers(signedOut()).GET(
          apiRequest(`/${search.id}`),
          searchContext(search.id),
        ),
        401,
      );

      expect(body.error.code).toBe("UNAUTHENTICATED");
    });
  });

  describe("PATCH", () => {
    it("renames a search without changing its criteria version or creating a run", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const { savedSearch, searchRun } = await success(
        await patch(search.id, { name: "  Backend roles  " }),
        200,
        patchedSchema,
      );

      expect(savedSearch).toMatchObject({
        name: "Backend roles",
        criteriaVersion: 1,
        criteriaHash: search.criteriaHash,
      });
      expect(searchRun).toBeNull();
      expect(await findRunsOf(search.id)).toEqual([]);
    });

    it("turns a search's email alerts off and on without changing its criteria version or creating a run", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const off = await success(
        await patch(search.id, { alertsEnabled: false }),
        200,
        patchedSchema,
      );
      expect(off.savedSearch).toMatchObject({
        alertsEnabled: false,
        criteriaVersion: 1,
      });
      expect(off.searchRun).toBeNull();
      expect((await findSavedSearch(search.id))?.alertsEnabled).toBe(false);

      const on = await success(
        await patch(search.id, { alertsEnabled: true }),
        200,
        patchedSchema,
      );
      expect(on.savedSearch.alertsEnabled).toBe(true);
      expect(await findRunsOf(search.id)).toEqual([]);
    });

    it("pauses a search without changing its criteria version or creating a run", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const { savedSearch, searchRun } = await success(
        await patch(search.id, { status: "paused" }),
        200,
        patchedSchema,
      );

      expect(savedSearch).toMatchObject({
        status: "paused",
        criteriaVersion: 1,
      });
      expect(searchRun).toBeNull();
      expect(await findRunsOf(search.id)).toEqual([]);
    });

    it.each(["paused", "archived"] as const)(
      "makes a run that was in flight finish superseded once the search is %s",
      async (status) => {
        const search = await createOwnedSearch(kit.users.userA.id);
        const run = await insertRun(search.id, { status: "pending" });

        await success(await patch(search.id, { status }), 200, patchedSchema);
        const result = await executeSearchRun(
          { db: testDb, now: () => NOW },
          run.id,
        );

        expect(result.status).toBe("superseded");
        expect(await findMatchesOf(run.id)).toEqual([]);
        expect((await findSavedSearch(search.id)).latestSearchRunId).toBeNull();
      },
    );

    it("resumes a paused search and starts an on_demand run", async () => {
      const search = await createOwnedSearch(kit.users.userA.id, {
        status: "paused",
      });

      const { savedSearch, searchRun } = await success(
        await patch(search.id, { status: "active" }),
        200,
        patchedSchema,
      );

      expect(savedSearch).toMatchObject({
        status: "active",
        criteriaVersion: 1,
      });
      expect(searchRun).toMatchObject({
        trigger: "on_demand",
        status: "complete",
        criteriaVersion: 1,
      });
      const runs = await findRunsOf(search.id);
      expect(runs).toHaveLength(1);
      expect(await findMatchesOf(runs[0].id)).toHaveLength(1);
    });

    it("raises the criteria version and runs a criteria_changed run when the criteria hash changes", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);
      const untouched = await createOwnedSearch(kit.users.userA.id, {
        name: "Untouched",
      });
      const untouchedBefore = await findSavedSearch(untouched.id);

      const { savedSearch, searchRun } = await success(
        await patch(search.id, {
          criteria: OTHER_CRITERIA_INPUT,
          expectedCriteriaVersion: 1,
        }),
        200,
        patchedSchema,
      );

      const canonical = canonicaliseCriteria(OTHER_CRITERIA_INPUT);
      expect(savedSearch).toMatchObject({
        criteria: canonical,
        criteriaVersion: 2,
      });
      expect(savedSearch.criteriaHash).not.toBe(search.criteriaHash);
      expect(searchRun).toMatchObject({
        trigger: "criteria_changed",
        criteriaVersion: 2,
        status: "complete",
      });
      const runs = await findRunsOf(search.id);
      expect(runs).toHaveLength(1);
      expect(runs[0].criteriaSnapshot).toEqual(canonical);
      expect(await findSavedSearch(untouched.id)).toEqual(untouchedBefore);
      expect(await findRunsOf(untouched.id)).toEqual([]);
    });

    it("does nothing when the criteria sent have the same hash as the stored criteria", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const { savedSearch, searchRun } = await success(
        await patch(search.id, {
          criteria: SEARCH_CRITERIA_INPUT,
          expectedCriteriaVersion: 1,
        }),
        200,
        patchedSchema,
      );

      expect(savedSearch.criteriaVersion).toBe(1);
      expect(searchRun).toBeNull();
      expect(await findRunsOf(search.id)).toEqual([]);
    });

    it("answers 409 CRITERIA_VERSION_CONFLICT for a stale expectedCriteriaVersion and changes nothing", async () => {
      const search = await createOwnedSearch(kit.users.userA.id, {
        criteriaVersion: 3,
      });

      const body = await failure(
        await patch(search.id, {
          name: OTHER_NAME,
          criteria: OTHER_CRITERIA_INPUT,
          expectedCriteriaVersion: 2,
        }),
        409,
      );

      expect(body.error.code).toBe("CRITERIA_VERSION_CONFLICT");
      const stored = await findSavedSearch(search.id);
      expect(stored.criteriaVersion).toBe(3);
      expect(stored.name).toBe(search.name);
      expect(await findRunsOf(search.id)).toEqual([]);
    });

    it("applies only one of two racing criteria edits made at the same version", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);
      const first = {
        ...OTHER_CRITERIA_INPUT,
        roles: [{ title: "Platform Engineer" }],
      };
      const second = {
        ...OTHER_CRITERIA_INPUT,
        roles: [{ title: "Site Reliability" }],
      };

      const responses = await Promise.all([
        patch(search.id, { criteria: first, expectedCriteriaVersion: 1 }),
        patch(search.id, { criteria: second, expectedCriteriaVersion: 1 }),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      const stored = await findSavedSearch(search.id);
      expect(stored.criteriaVersion).toBe(2);
      expect(await findRunsOf(search.id)).toHaveLength(1);
    });

    it("answers 401 UNAUTHENTICATED for a signed-out visitor and changes nothing", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const body = await failure(
        await patch(search.id, { name: OTHER_NAME }, { headers: signedOut() }),
        401,
      );

      expect(body.error.code).toBe("UNAUTHENTICATED");
      expect((await findSavedSearch(search.id)).name).toBe(search.name);
    });

    it("answers 403 INVALID_ORIGIN for a cross-site request and changes nothing", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const body = await failure(
        await patch(
          search.id,
          { name: OTHER_NAME },
          { origin: "https://evil.example" },
        ),
        403,
      );

      expect(body.error.code).toBe("INVALID_ORIGIN");
      expect((await findSavedSearch(search.id)).name).toBe(search.name);
    });

    it("answers 400 INVALID_JSON for a body that is not JSON", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const body = await failure(
        await patch(search.id, undefined, { rawBody: "{not json" }),
        400,
      );

      expect(body.error.code).toBe("INVALID_JSON");
    });

    it("answers 413 PAYLOAD_TOO_LARGE for a body over 8 KB and changes nothing", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const body = await failure(
        await patch(search.id, { name: "n".repeat(MAX_BODY_BYTES + 1) }),
        413,
      );

      expect(body.error.code).toBe("PAYLOAD_TOO_LARGE");
      expect((await findSavedSearch(search.id)).name).toBe(search.name);
    });

    const INVALID_BODIES: { problem: string; body: unknown; field: string }[] =
      [
        { problem: "no changes", body: {}, field: "" },
        { problem: "a blank name", body: { name: "   " }, field: "name" },
        {
          problem: "a name over 80 characters",
          body: { name: "n".repeat(81) },
          field: "name",
        },
        {
          problem: "an unknown status",
          body: { status: "deleted" },
          field: "status",
        },
        {
          problem: "an unknown key",
          body: { userId: "someone-else" },
          field: "",
        },
        {
          problem: "criteria without expectedCriteriaVersion",
          body: { criteria: OTHER_CRITERIA_INPUT },
          field: "expectedCriteriaVersion",
        },
        {
          problem: "criteria with no role",
          body: {
            criteria: { ...OTHER_CRITERIA_INPUT, roles: [] },
            expectedCriteriaVersion: 1,
          },
          field: "criteria.roles",
        },
      ];

    it.each(INVALID_BODIES)(
      "answers 422 INVALID_FIELD for $problem and changes nothing",
      async ({ body, field }) => {
        const search = await createOwnedSearch(kit.users.userA.id);

        const parsed = await failure(await patch(search.id, body), 422);

        expect(parsed.error.code).toBe("INVALID_FIELD");
        expect(parsed.error.details?.length).toBeGreaterThan(0);
        if (field) {
          expect(parsed.error.details?.map((detail) => detail.field)).toContain(
            field,
          );
        }
        expect((await findSavedSearch(search.id)).name).toBe(search.name);
        expect(await findRunsOf(search.id)).toEqual([]);
      },
    );
  });

  describe("DELETE", () => {
    it("removes the search with its runs and matches and leaves the person's other searches alone", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);
      const other = await createOwnedSearch(kit.users.userA.id, {
        name: "Keep me",
      });
      const run = await insertRun(search.id, { status: "complete" });
      await insertMatch(run.id, kit.jobId);
      await insertRun(other.id, { status: "complete" });

      const { id } = await success(
        await handlers().DELETE(
          apiRequest(`/${search.id}`, { method: "DELETE" }),
          searchContext(search.id),
        ),
        200,
        deletedSchema,
      );

      expect(id).toBe(search.id);
      expect(
        await testDb
          .select()
          .from(savedSearches)
          .where(eq(savedSearches.id, search.id)),
      ).toEqual([]);
      expect(await findRunsOf(search.id)).toEqual([]);
      expect(await findMatchesOf(run.id)).toEqual([]);
      expect((await findSavedSearch(other.id)).name).toBe("Keep me");
      expect(await findRunsOf(other.id)).toHaveLength(1);
    });

    it("answers 403 INVALID_ORIGIN for a cross-site request and deletes nothing", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const body = await failure(
        await handlers().DELETE(
          apiRequest(`/${search.id}`, {
            method: "DELETE",
            origin: "https://evil.example",
          }),
          searchContext(search.id),
        ),
        403,
      );

      expect(body.error.code).toBe("INVALID_ORIGIN");
      expect(await findSavedSearch(search.id)).toBeDefined();
    });

    it("answers 401 UNAUTHENTICATED for a signed-out visitor and deletes nothing", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const body = await failure(
        await handlers(signedOut()).DELETE(
          apiRequest(`/${search.id}`, { method: "DELETE" }),
          searchContext(search.id),
        ),
        401,
      );

      expect(body.error.code).toBe("UNAUTHENTICATED");
      expect(await findSavedSearch(search.id)).toBeDefined();
    });
  });
});
