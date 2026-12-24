import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { applications } from "../../../db/application-schema";
import {
  createRunDetailHandler,
  createRunHandlers,
} from "../../../lib/searches/run-routes";
import { endConnection, testDb } from "../db";
import {
  CRITERIA,
  NOW,
  createJob,
  insertMatch,
  insertRun,
  minutesFrom,
} from "../db/search-run-fixtures";
import {
  apiRequest,
  createOwnedSearch,
  failure,
  limiter,
  pointToLatestRun,
  routeDeps,
  runContext,
  runSummarySchema,
  searchContext,
  signedOut,
  startRouteKit,
  stopRouteKit,
  success,
  type RouteKit,
} from "./route-kit";

const historySchema = z.object({
  runs: z.array(runSummarySchema.extend({ isLatest: z.boolean() })),
  nextCursor: z.string().nullable(),
});

const resultSchema = z.object({
  rank: z.number().int(),
  jobId: z.uuid(),
  title: z.string(),
  company: z.object({ id: z.uuid(), name: z.string() }),
  location: z.string().nullable(),
  workMode: z.string(),
  salary: z.unknown(),
  fitSummary: z.string().min(1),
  reasons: z.array(z.string()),
  missingInformation: z.array(z.string()),
  jobClosed: z.boolean(),
  applyUrl: z.url().nullable(),
  lastCheckedAt: z.iso.datetime(),
  application: z
    .object({ status: z.string(), reviewState: z.string() })
    .nullable(),
});

const detailSchema = z.object({
  id: z.uuid(),
  status: z.string(),
  trigger: z.string(),
  criteriaVersion: z.number().int(),
  criteria: z.record(z.string(), z.unknown()),
  requestedAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  isLatest: z.boolean(),
  partialCoverage: z.boolean(),
  results: z.array(resultSchema),
});

describe("run history and run detail routes", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  function history(
    searchId: string,
    query = "",
    headers: Headers = kit.users.userA.headers(),
  ) {
    const { GET } = createRunHandlers({
      ...routeDeps(kit, headers),
      checkRunNowLimit: limiter().checkRunNowLimit,
    });
    return GET(
      apiRequest(`/${searchId}/runs${query}`),
      searchContext(searchId),
    );
  }

  function detail(
    searchId: string,
    runId: string,
    headers: Headers = kit.users.userA.headers(),
  ) {
    const GET = createRunDetailHandler(routeDeps(kit, headers));
    return GET(
      apiRequest(`/${searchId}/runs/${runId}`),
      runContext(searchId, runId),
    );
  }

  describe("GET /api/saved-searches/:searchId/runs", () => {
    it("lists run summaries newest first and marks the latest completed run", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);
      const older = await insertRun(search.id, {
        status: "complete",
        trigger: "created",
        requestedAt: minutesFrom(NOW, -20),
        completedAt: minutesFrom(NOW, -19),
        resultCount: 3,
      });
      const newer = await insertRun(search.id, {
        status: "complete",
        trigger: "on_demand",
        requestedAt: minutesFrom(NOW, -10),
        completedAt: minutesFrom(NOW, -9),
        resultCount: 1,
        partialCoverage: true,
        criteriaVersion: 2,
      });
      const pending = await insertRun(search.id, {
        status: "pending",
        trigger: "criteria_changed",
        requestedAt: minutesFrom(NOW, -1),
        criteriaVersion: 2,
      });
      await pointToLatestRun(search.id, newer.id);

      const { runs, nextCursor } = await success(
        await history(search.id),
        200,
        historySchema,
      );

      expect(nextCursor).toBeNull();
      expect(runs).toEqual([
        {
          id: pending.id,
          status: "pending",
          trigger: "criteria_changed",
          criteriaVersion: 2,
          requestedAt: minutesFrom(NOW, -1).toISOString(),
          completedAt: null,
          resultCount: null,
          partialCoverage: false,
          isLatest: false,
        },
        {
          id: newer.id,
          status: "complete",
          trigger: "on_demand",
          criteriaVersion: 2,
          requestedAt: minutesFrom(NOW, -10).toISOString(),
          completedAt: minutesFrom(NOW, -9).toISOString(),
          resultCount: 1,
          partialCoverage: true,
          isLatest: true,
        },
        {
          id: older.id,
          status: "complete",
          trigger: "created",
          criteriaVersion: 1,
          requestedAt: minutesFrom(NOW, -20).toISOString(),
          completedAt: minutesFrom(NOW, -19).toISOString(),
          resultCount: 3,
          partialCoverage: false,
          isLatest: false,
        },
      ]);
    });

    it("pages with an opaque cursor that stays stable when a newer run arrives between pages", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);
      const sameMoment = minutesFrom(NOW, -5);
      const expectedOrder: string[] = [];
      for (const requestedAt of [
        minutesFrom(NOW, -40),
        minutesFrom(NOW, -30),
        sameMoment,
        sameMoment,
        minutesFrom(NOW, -1),
      ]) {
        const run = await insertRun(search.id, { requestedAt });
        expectedOrder.push(run.id);
      }

      const firstPage = await success(
        await history(search.id, "?limit=2"),
        200,
        historySchema,
      );
      await insertRun(search.id, { requestedAt: NOW });
      const secondPage = await success(
        await history(
          search.id,
          `?limit=2&cursor=${encodeURIComponent(firstPage.nextCursor ?? "")}`,
        ),
        200,
        historySchema,
      );
      const thirdPage = await success(
        await history(
          search.id,
          `?limit=2&cursor=${encodeURIComponent(secondPage.nextCursor ?? "")}`,
        ),
        200,
        historySchema,
      );

      const seen = [firstPage, secondPage, thirdPage].flatMap((page) =>
        page.runs.map((run) => run.id),
      );
      expect(firstPage.nextCursor).toEqual(expect.any(String));
      expect(firstPage.runs).toHaveLength(2);
      expect(secondPage.runs).toHaveLength(2);
      expect(thirdPage.runs).toHaveLength(1);
      expect(thirdPage.nextCursor).toBeNull();
      expect(new Set(seen).size).toBe(expectedOrder.length);
      expect([...seen].sort()).toEqual([...expectedOrder].sort());
      expect(seen[0]).toBe(expectedOrder[4]);
      expect(seen[4]).toBe(expectedOrder[0]);
    });

    const INVALID_QUERIES: { problem: string; query: string; field: string }[] =
      [
        { problem: "a zero limit", query: "?limit=0", field: "limit" },
        { problem: "a limit over 50", query: "?limit=51", field: "limit" },
        { problem: "a non-numeric limit", query: "?limit=ten", field: "limit" },
        {
          problem: "a cursor the server did not issue",
          query: "?cursor=not-a-cursor",
          field: "cursor",
        },
      ];

    it.each(INVALID_QUERIES)(
      "answers 422 INVALID_FIELD naming $field for $problem",
      async ({ query, field }) => {
        const search = await createOwnedSearch(kit.users.userA.id);

        const body = await failure(await history(search.id, query), 422);

        expect(body.error.code).toBe("INVALID_FIELD");
        expect(body.error.details?.map((detail) => detail.field)).toContain(
          field,
        );
      },
    );

    it("answers 401 UNAUTHENTICATED for a signed-out visitor", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);

      const body = await failure(
        await history(search.id, "", signedOut()),
        401,
      );

      expect(body.error.code).toBe("UNAUTHENTICATED");
    });
  });

  describe("GET /api/saved-searches/:searchId/runs/:runId", () => {
    it("returns the run with its criteria snapshot and ranked results including closed jobs and the caller's own application", async () => {
      const { userA, userB } = kit.users;
      const search = await createOwnedSearch(userA.id);
      const closedJob = await createJob(kit.boardId, {
        title: "Platform Engineer",
        closedAt: NOW,
      });
      const run = await insertRun(search.id, {
        status: "complete",
        trigger: "criteria_changed",
        criteriaVersion: 3,
        completedAt: NOW,
        resultCount: 2,
      });
      await insertMatch(run.id, closedJob.id, { rank: 2 });
      await insertMatch(run.id, kit.jobId, {
        rank: 1,
        reasons: ["Title matches backend engineer"],
        missingInformation: ["salary"],
      });
      await pointToLatestRun(search.id, run.id);
      await testDb.insert(applications).values([
        {
          userId: userA.id,
          jobId: kit.jobId,
          status: "applied",
          reviewState: "saved",
          appliedAt: NOW,
          statusChangedAt: NOW,
        },
        {
          userId: userB.id,
          jobId: closedJob.id,
          status: "company_rejected",
          reviewState: "dismissed",
          statusChangedAt: NOW,
        },
      ]);

      const body = await success(
        await detail(search.id, run.id),
        200,
        detailSchema,
      );

      expect(body).toMatchObject({
        id: run.id,
        status: "complete",
        trigger: "criteria_changed",
        criteriaVersion: 3,
        criteria: CRITERIA,
        completedAt: NOW.toISOString(),
        isLatest: true,
        partialCoverage: false,
      });
      expect(body.results.map((result) => result.rank)).toEqual([1, 2]);
      expect(body.results[0]).toMatchObject({
        jobId: kit.jobId,
        title: "Backend Engineer",
        company: { name: expect.any(String) },
        location: "London, UK",
        workMode: "remote",
        salary: { min: 50000, max: 60000, currency: "GBP", period: "year" },
        reasons: ["Title matches backend engineer"],
        missingInformation: ["salary"],
        jobClosed: false,
        applyUrl: expect.stringMatching(/^https:\/\//),
        application: { status: "applied", reviewState: "saved" },
      });
      expect(body.results[1]).toMatchObject({
        jobId: closedJob.id,
        jobClosed: true,
        applyUrl: null,
        application: null,
      });
    });

    it("keeps an older run readable with its own results after a newer run completed", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);
      const older = await insertRun(search.id, {
        status: "complete",
        requestedAt: minutesFrom(NOW, -20),
      });
      await insertMatch(older.id, kit.jobId);
      const newer = await insertRun(search.id, {
        status: "complete",
        requestedAt: minutesFrom(NOW, -10),
      });
      await pointToLatestRun(search.id, newer.id);

      const body = await success(
        await detail(search.id, older.id),
        200,
        detailSchema,
      );

      expect(body.isLatest).toBe(false);
      expect(body.results).toHaveLength(1);
    });

    it.each(["superseded", "failed", "pending"] as const)(
      "returns no results for a %s run",
      async (status) => {
        const search = await createOwnedSearch(kit.users.userA.id);
        const run = await insertRun(search.id, { status });
        await insertMatch(run.id, kit.jobId);

        const body = await success(
          await detail(search.id, run.id),
          200,
          detailSchema,
        );

        expect(body.status).toBe(status);
        expect(body.results).toEqual([]);
      },
    );

    it("answers 404 for a run that belongs to a different search of the same person", async () => {
      const { userA } = kit.users;
      const search = await createOwnedSearch(userA.id);
      const other = await createOwnedSearch(userA.id);
      const otherRun = await insertRun(other.id, { status: "complete" });

      const body = await failure(await detail(search.id, otherRun.id), 404);

      expect(body.error.code).toBe("SEARCH_RUN_NOT_FOUND");
    });

    it("answers 401 UNAUTHENTICATED for a signed-out visitor", async () => {
      const search = await createOwnedSearch(kit.users.userA.id);
      const run = await insertRun(search.id, { status: "complete" });

      const body = await failure(
        await detail(search.id, run.id, signedOut()),
        401,
      );

      expect(body.error.code).toBe("UNAUTHENTICATED");
    });
  });
});
