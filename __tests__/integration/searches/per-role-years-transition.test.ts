import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import type { CanonicalCriteria } from "../../../lib/domain/canonicalise-criteria";
import { createSavedSearchHandler } from "../../../lib/searches/create-saved-search-route";
import { creationIdempotencyKey } from "../../../lib/searches/create-saved-search";
import { criteriaHash } from "../../../lib/searches/criteria-hash";
import { createSavedSearchHandlers } from "../../../lib/searches/saved-search-routes";
import { endConnection } from "../db";
import { allRuns, savedSearchesOf } from "../db/onboarding-fixtures";
import { runPerRoleYearsMigration } from "../db/per-role-years-migration-sql";
import {
  NOW,
  createSavedSearch,
  findRunsOf,
  findSavedSearch,
  insertRun,
} from "../db/search-run-fixtures";
import {
  apiRequest,
  routeDeps,
  runSummarySchema,
  savedSearchSchema,
  searchContext,
  startRouteKit,
  stopRouteKit,
  success,
  type RouteKit,
} from "./route-kit";

const CLIENT_KEY = "pre-migration-create-key";

const V1_CRITERIA = {
  schemaVersion: 1,
  roles: ["backend engineer", "data engineer"],
  location: "london",
  workMode: "remote",
  yearsExperience: 4,
  minSalary: 60000,
  salaryPeriod: "year",
  salaryCurrency: "GBP",
  skills: ["typescript"],
} as const;

const V1_HASH = criteriaHash(V1_CRITERIA as unknown as CanonicalCriteria);

const SAME_CRITERIA_IN_NEW_SHAPE = {
  roles: [
    { title: "Backend Engineer", yearsExperience: 4 },
    { title: "Data Engineer", yearsExperience: 4 },
  ],
  location: "london",
  workMode: "remote",
  minSalary: 60000,
  salaryPeriod: "year",
  salaryCurrency: "GBP",
  skills: ["TypeScript"],
} as const;

const patchedSchema = z.object({
  savedSearch: savedSearchSchema,
  searchRun: runSummarySchema.nullable(),
});

const createdSchema = z.object({
  savedSearch: z.object({ id: z.uuid() }),
  searchRun: z.object({ id: z.uuid() }),
});

describe("saved searches across the per-role years deploy", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  async function createV1Search() {
    return createSavedSearch({
      userId: kit.users.userA.id,
      criteria: V1_CRITERIA,
      criteriaHash: V1_HASH,
    });
  }

  function patch(searchId: string, body: unknown) {
    return createSavedSearchHandlers(
      routeDeps(kit, kit.users.userA.headers()),
    ).PATCH(
      apiRequest(`/${searchId}`, { method: "PATCH", body }),
      searchContext(searchId),
    );
  }

  function create(body: unknown) {
    return createSavedSearchHandler(routeDeps(kit, kit.users.userA.headers()))(
      apiRequest("", { method: "POST", body, key: CLIENT_KEY }),
    );
  }

  it("treats a PATCH with the migrated criteria as no change after the data migration", async () => {
    const search = await createV1Search();
    await runPerRoleYearsMigration();
    const migrated = await findSavedSearch(search.id);

    const { savedSearch, searchRun } = await success(
      await patch(search.id, {
        criteria: SAME_CRITERIA_IN_NEW_SHAPE,
        expectedCriteriaVersion: 1,
      }),
      200,
      patchedSchema,
    );

    expect(savedSearch.criteriaVersion).toBe(1);
    expect(savedSearch.criteriaHash).toBe(migrated.criteriaHash);
    expect(searchRun).toBeNull();
    expect(await findRunsOf(search.id)).toEqual([]);
  });

  it("treats a PATCH with the same criteria in the new shape as no change for a search still stored as version 1", async () => {
    const search = await createV1Search();

    const { savedSearch, searchRun } = await success(
      await patch(search.id, {
        criteria: SAME_CRITERIA_IN_NEW_SHAPE,
        expectedCriteriaVersion: 1,
      }),
      200,
      patchedSchema,
    );

    expect(savedSearch.criteriaVersion).toBe(1);
    expect(searchRun).toBeNull();
    expect(await findRunsOf(search.id)).toEqual([]);
  });

  it("replays a creation made before the migration when the same criteria come back in the new shape", async () => {
    const search = await createV1Search();
    const firstRun = await insertRun(search.id, {
      idempotencyKey: creationIdempotencyKey(
        "create-search",
        kit.users.userA.id,
        CLIENT_KEY,
      ),
      criteriaSnapshot: V1_CRITERIA,
      status: "complete",
      completedAt: NOW,
      resultCount: 0,
    });

    const replayed = await success(
      await create({ criteria: SAME_CRITERIA_IN_NEW_SHAPE }),
      201,
      createdSchema,
    );

    expect(replayed.savedSearch.id).toBe(search.id);
    expect(replayed.searchRun.id).toBe(firstRun.id);
    expect(await savedSearchesOf(kit.users.userA.id)).toHaveLength(1);
    expect(await allRuns()).toHaveLength(1);
  });
});
