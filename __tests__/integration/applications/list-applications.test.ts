import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { createApplicationsListHandler } from "../../../lib/applications/applications-routes";
import { endConnection } from "../db";
import { NOW, createJob, minutesFrom } from "../db/search-run-fixtures";
import {
  applicationDeps,
  applicationRequest,
  createJobs,
  failure,
  insertApplication,
  listedApplicationSchema,
  removeApplication,
  signedOut,
  startRouteKit,
  stopRouteKit,
  success,
  touchApplication,
  type RouteKit,
} from "./route-kit";

const DEFAULT_PAGE_SIZE = 20;

const listSchema = z.object({
  applications: z.array(listedApplicationSchema),
  nextCursor: z.string().nullable(),
});

describe("GET /api/applications", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  function list(query = "", headers: Headers = kit.users.userA.headers()) {
    const GET = createApplicationsListHandler(applicationDeps(kit, headers));
    return GET(applicationRequest(query));
  }

  async function listPage(query: string) {
    return success(await list(query), 200, listSchema);
  }

  async function collectPages(limit: number) {
    const pages: z.output<typeof listSchema>[] = [];
    let cursor: string | null = null;
    do {
      const query: string =
        `?limit=${limit}` +
        (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "");
      const page = await listPage(query);
      pages.push(page);
      cursor = page.nextCursor;
    } while (cursor);
    return pages;
  }

  function idsOf(pages: z.output<typeof listSchema>[]) {
    return pages.flatMap((page) => page.applications.map((app) => app.jobId));
  }

  it("lists only the caller's records, newest update first, with job summary and jobClosed", async () => {
    const { userA, userB } = kit.users;
    const closedJob = await createJob(kit.boardId, {
      title: "Platform Engineer",
      closedAt: NOW,
    });
    const [otherJobId] = await createJobs(kit, 1);
    await insertApplication(userA.id, kit.jobId, {
      status: "applied",
      reviewState: "saved",
      appliedAt: minutesFrom(NOW, -30),
      statusChangedAt: minutesFrom(NOW, -30),
      createdAt: minutesFrom(NOW, -60),
      updatedAt: minutesFrom(NOW, -10),
    });
    await insertApplication(userA.id, closedJob.id, {
      updatedAt: minutesFrom(NOW, -5),
    });
    await insertApplication(userB.id, otherJobId, { status: "applied" });

    const { applications, nextCursor } = await listPage("");

    expect(nextCursor).toBeNull();
    expect(applications.map((application) => application.jobId)).toEqual([
      closedJob.id,
      kit.jobId,
    ]);
    expect(applications[0]).toMatchObject({
      status: "not_applied",
      reviewState: "opened",
      appliedAt: null,
      jobClosed: true,
      title: "Platform Engineer",
    });
    expect(applications[1]).toEqual(
      expect.objectContaining({
        status: "applied",
        reviewState: "saved",
        appliedAt: minutesFrom(NOW, -30).toISOString(),
        statusChangedAt: minutesFrom(NOW, -30).toISOString(),
        createdAt: minutesFrom(NOW, -60).toISOString(),
        updatedAt: minutesFrom(NOW, -10).toISOString(),
        jobClosed: false,
        title: "Backend Engineer",
      }),
    );
    expect(applications[1]).not.toHaveProperty("userId");
  });

  it("gives each record the job's location, salary, last check and Apply link, and no Apply link once the role closes", async () => {
    const { userA } = kit.users;
    const openJob = await createJob(kit.boardId, {
      title: "Data Engineer",
      lastSeenAt: minutesFrom(NOW, -90),
    });
    const closedJob = await createJob(kit.boardId, { closedAt: NOW });
    await insertApplication(userA.id, openJob.id, {
      updatedAt: minutesFrom(NOW, -5),
    });
    await insertApplication(userA.id, closedJob.id, {
      updatedAt: minutesFrom(NOW, -10),
    });

    const { applications } = await listPage("");

    expect(applications[0]).toMatchObject({
      location: openJob.locationText,
      salary: { min: 50000, max: 60000, currency: "GBP", period: "year" },
      lastCheckedAt: minutesFrom(NOW, -90).toISOString(),
      applyUrl: openJob.applyUrl,
    });
    expect(applications[1]).toMatchObject({ jobClosed: true, applyUrl: null });
  });

  it("returns an empty page when the caller has no records", async () => {
    await insertApplication(kit.users.userB.id, kit.jobId);

    const page = await listPage("");

    expect(page).toEqual({ applications: [], nextCursor: null });
  });

  describe("filters", () => {
    const FILTERS: { query: string; expected: number[] }[] = [
      { query: "?status=applied", expected: [0, 1] },
      { query: "?status=user_withdrew", expected: [3] },
      { query: "?reviewState=saved", expected: [0, 2] },
      { query: "?status=applied&reviewState=saved", expected: [0] },
      { query: "?status=company_rejected", expected: [] },
    ];

    it.each(FILTERS)(
      "narrows the caller's records for $query",
      async ({ query, expected }) => {
        const { userA, userB } = kit.users;
        const jobIds = await createJobs(kit, 5);
        const shapes = [
          { status: "applied", reviewState: "saved" },
          { status: "applied", reviewState: "opened" },
          { status: "not_applied", reviewState: "saved" },
          { status: "user_withdrew", reviewState: "dismissed" },
        ] as const;
        for (const [index, shape] of shapes.entries()) {
          await insertApplication(userA.id, jobIds[index], {
            ...shape,
            updatedAt: minutesFrom(NOW, -index),
          });
        }
        await insertApplication(userB.id, jobIds[4], {
          status: "applied",
          reviewState: "saved",
        });

        const { applications } = await listPage(query);

        expect(applications.map((application) => application.jobId)).toEqual(
          expected.map((index) => jobIds[index]),
        );
      },
    );
  });

  describe("pagination", () => {
    it("returns 20 records by default and an opaque cursor for the rest", async () => {
      const jobIds = await createJobs(kit, DEFAULT_PAGE_SIZE + 1);
      for (const [index, jobId] of jobIds.entries()) {
        await insertApplication(kit.users.userA.id, jobId, {
          updatedAt: minutesFrom(NOW, -index),
        });
      }

      const first = await listPage("");
      const second = await listPage(
        `?cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
      );

      expect(first.applications).toHaveLength(DEFAULT_PAGE_SIZE);
      expect(first.nextCursor).toEqual(expect.any(String));
      expect(second.applications.map((app) => app.jobId)).toEqual([
        jobIds[DEFAULT_PAGE_SIZE],
      ]);
      expect(second.nextCursor).toBeNull();
    });

    it("pages in updated order without gaps or duplicates", async () => {
      const jobIds = await createJobs(kit, 5);
      for (const [index, jobId] of jobIds.entries()) {
        await insertApplication(kit.users.userA.id, jobId, {
          updatedAt: minutesFrom(NOW, -index),
        });
      }

      const pages = await collectPages(2);

      expect(pages.map((page) => page.applications.length)).toEqual([2, 2, 1]);
      expect(pages[2].nextCursor).toBeNull();
      expect(idsOf(pages)).toEqual(jobIds);
    });

    it("pages through records that share one updated time in a stable order", async () => {
      const jobIds = await createJobs(kit, 5);
      for (const jobId of jobIds) {
        await insertApplication(kit.users.userA.id, jobId, {
          updatedAt: NOW,
        });
      }

      const everything = await listPage("?limit=50");
      const pages = await collectPages(2);

      expect(everything.applications).toHaveLength(5);
      expect(idsOf(pages)).toEqual(
        everything.applications.map((application) => application.jobId),
      );
      expect(new Set(idsOf(pages)).size).toBe(5);
    });

    it("keeps every earlier record exactly once when a newer record arrives between pages", async () => {
      const { userA } = kit.users;
      const jobIds = await createJobs(kit, 5);
      for (const [index, jobId] of jobIds.entries()) {
        await insertApplication(userA.id, jobId, {
          updatedAt: minutesFrom(NOW, -index - 10),
        });
      }

      const first = await listPage("?limit=2");
      await insertApplication(userA.id, kit.jobId, { updatedAt: NOW });
      const second = await listPage(
        `?limit=2&cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
      );
      const third = await listPage(
        `?limit=2&cursor=${encodeURIComponent(second.nextCursor ?? "")}`,
      );

      expect(idsOf([first, second, third])).toEqual(jobIds);
    });

    it("skips a record that moved ahead of the cursor instead of repeating its neighbours", async () => {
      const { userA } = kit.users;
      const jobIds = await createJobs(kit, 5);
      for (const [index, jobId] of jobIds.entries()) {
        await insertApplication(userA.id, jobId, {
          updatedAt: minutesFrom(NOW, -index - 10),
        });
      }

      const first = await listPage("?limit=2");
      const oldest = jobIds[4];
      await touchApplication(userA.id, oldest, NOW);
      const second = await listPage(
        `?limit=2&cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
      );

      const seen = idsOf([first, second]);
      expect(new Set(seen).size).toBe(seen.length);
      expect(seen).toEqual(jobIds.slice(0, 4));
    });

    it("keeps paging when the record at the cursor is removed between pages", async () => {
      const { userA } = kit.users;
      const jobIds = await createJobs(kit, 4);
      for (const [index, jobId] of jobIds.entries()) {
        await insertApplication(userA.id, jobId, {
          updatedAt: minutesFrom(NOW, -index),
        });
      }

      const first = await listPage("?limit=2");
      await removeApplication(userA.id, jobIds[1]);
      const second = await listPage(
        `?limit=2&cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
      );

      expect(second.applications.map((app) => app.jobId)).toEqual([
        jobIds[2],
        jobIds[3],
      ]);
    });

    it("applies filters while paging", async () => {
      const { userA } = kit.users;
      const jobIds = await createJobs(kit, 4);
      for (const [index, jobId] of jobIds.entries()) {
        await insertApplication(userA.id, jobId, {
          status: index % 2 === 0 ? "applied" : "not_applied",
          updatedAt: minutesFrom(NOW, -index),
        });
      }

      const first = await listPage("?status=applied&limit=1");
      const second = await listPage(
        `?status=applied&limit=1&cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
      );

      expect([first, second].flatMap((page) => page.applications)).toEqual([
        expect.objectContaining({ jobId: jobIds[0] }),
        expect.objectContaining({ jobId: jobIds[2] }),
      ]);
      expect(second.nextCursor).toBeNull();
    });
  });

  const INVALID_QUERIES: { problem: string; query: string; field: string }[] = [
    { problem: "a zero limit", query: "?limit=0", field: "limit" },
    { problem: "a limit over 50", query: "?limit=51", field: "limit" },
    { problem: "a non-numeric limit", query: "?limit=ten", field: "limit" },
    {
      problem: "a cursor the server did not issue",
      query: "?cursor=not-a-cursor",
      field: "cursor",
    },
    {
      problem: "an unknown status",
      query: "?status=archived",
      field: "status",
    },
    {
      problem: "an unknown review state",
      query: "?reviewState=starred",
      field: "reviewState",
    },
    {
      problem: "an injection string as the status",
      query: `?status=${encodeURIComponent("applied'; DROP TABLE applications;--")}`,
      field: "status",
    },
  ];

  it.each(INVALID_QUERIES)(
    "answers 422 INVALID_FIELD naming $field for $problem",
    async ({ query, field }) => {
      const body = await failure(await list(query), 422);

      expect(body.error.code).toBe("INVALID_FIELD");
      expect(body.error.details?.map((detail) => detail.field)).toContain(
        field,
      );
    },
  );

  it("answers 401 UNAUTHENTICATED for a signed-out visitor", async () => {
    const body = await failure(await list("", signedOut()), 401);

    expect(body.error.code).toBe("UNAUTHENTICATED");
  });
});
