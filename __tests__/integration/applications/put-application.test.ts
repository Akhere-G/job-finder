import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { jobs } from "../../../db/job-schema";
import type { Database } from "../../../db/types";
import { createApplicationHandlers } from "../../../lib/applications/applications-routes";
import { APPLICATION_STATUSES } from "../../../lib/domain/application-transitions";
import { endConnection, testDb } from "../db";
import {
  MISSING_ID,
  NOW,
  createJob,
  hoursFrom,
} from "../db/search-run-fixtures";
import {
  MAX_BODY_BYTES,
  NOT_A_UUID,
  applicationContext,
  applicationDeps,
  applicationRequest,
  applicationSchema,
  failure,
  findApplication,
  findApplicationsOf,
  insertApplication,
  signedOut,
  startRouteKit,
  stopRouteKit,
  success,
  type RouteKit,
} from "./route-kit";

const LATER = new Date("2026-12-21T15:00:00.000Z");

const putSchema = z.object({ application: applicationSchema });

function runFirst<T extends object>(
  builder: T,
  before: () => Promise<void>,
): T {
  return new Proxy(builder, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      if (property === "then") {
        return (
          onFulfilled?: (result: unknown) => unknown,
          onRejected?: (error: unknown) => unknown,
        ) =>
          before()
            .then(() => target)
            .then(onFulfilled, onRejected);
      }
      return (...args: unknown[]) => {
        const result: unknown = Reflect.apply(value, target, args);
        return typeof result === "object" && result !== null
          ? runFirst(result, before)
          : result;
      };
    },
  });
}

function deletingJobBeforeInsert(db: Database, jobId: string): Database {
  const deleteJob = async () => {
    await testDb.delete(jobs).where(eq(jobs.id, jobId));
  };
  const withDeletingInsert = (tx: Database): Database =>
    new Proxy(tx, {
      get(target, property) {
        const value = Reflect.get(target, property, target);
        if (property === "insert" && typeof value === "function") {
          return (...args: unknown[]) => {
            const builder: unknown = Reflect.apply(value, target, args);
            if (typeof builder !== "object" || builder === null) {
              throw new Error("Insert did not return a query builder");
            }
            return runFirst(builder, deleteJob);
          };
        }
        if (property === "transaction" && typeof value === "function") {
          return (callback: (inner: Database) => Promise<unknown>) =>
            Reflect.apply(value, target, [
              (inner: Database) => callback(withDeletingInsert(inner)),
            ]);
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return withDeletingInsert(db);
}

type PutOptions = {
  headers?: Headers;
  now?: () => Date;
  origin?: string;
  rawBody?: string;
};

describe("PUT /api/applications/:jobId", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  function put(
    jobId: string,
    body: unknown,
    {
      headers = kit.users.userA.headers(),
      now = () => NOW,
      origin,
      rawBody,
    }: PutOptions = {},
  ) {
    const { PUT } = createApplicationHandlers(
      applicationDeps(kit, headers, now),
    );
    return PUT(
      applicationRequest(`/${jobId}`, { method: "PUT", body, origin, rawBody }),
      applicationContext(jobId),
    );
  }

  describe("creating a record", () => {
    it("answers 201 with the defaults when the body is empty", async () => {
      const { application } = await success(
        await put(kit.jobId, {}),
        201,
        putSchema,
      );

      expect(application).toEqual({
        jobId: kit.jobId,
        status: null,
        reviewState: "opened",
        appliedAt: null,
        statusChangedAt: NOW.toISOString(),
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
        jobClosed: false,
      });
      expect(
        await findApplication(kit.users.userA.id, kit.jobId),
      ).toMatchObject({
        status: null,
        reviewState: "opened",
        appliedAt: null,
      });
    });

    it.each(APPLICATION_STATUSES)(
      "answers 201 and stores status %s",
      async (status) => {
        const { application } = await success(
          await put(kit.jobId, { status }),
          201,
          putSchema,
        );

        const expectedAppliedAt = status === "saved" ? null : NOW;
        expect(application).toMatchObject({
          status,
          reviewState: "opened",
          appliedAt: expectedAppliedAt?.toISOString() ?? null,
          statusChangedAt: NOW.toISOString(),
        });
        const stored = await findApplication(kit.users.userA.id, kit.jobId);
        expect(stored.status).toBe(status);
        expect(stored.appliedAt).toEqual(expectedAppliedAt);
      },
    );

    it("keeps the default status when only the review state is sent", async () => {
      const { application } = await success(
        await put(kit.jobId, { reviewState: "dismissed" }),
        201,
        putSchema,
      );

      expect(application).toMatchObject({
        status: null,
        reviewState: "dismissed",
        appliedAt: null,
      });
    });

    it("clears the status when null is sent", async () => {
      await insertApplication(kit.users.userA.id, kit.jobId, {
        status: "saved",
      });

      const { application } = await success(
        await put(kit.jobId, { status: null }),
        200,
        putSchema,
      );

      expect(application).toMatchObject({ status: null, appliedAt: null });
    });

    it("takes every timestamp from the injected clock", async () => {
      const { application } = await success(
        await put(kit.jobId, { status: "applied" }, { now: () => LATER }),
        201,
        putSchema,
      );

      expect(application.appliedAt).toBe(LATER.toISOString());
      expect(application.createdAt).toBe(LATER.toISOString());
      expect(application.updatedAt).toBe(LATER.toISOString());
    });

    it("tracks a closed job and reports jobClosed", async () => {
      const closed = await createJob(kit.boardId, { closedAt: NOW });

      const { application } = await success(
        await put(closed.id, { status: "saved" }),
        201,
        putSchema,
      );

      expect(application.jobClosed).toBe(true);
    });

    it("leaves one record when two first requests for the same job arrive together", async () => {
      const responses = await Promise.all([
        put(kit.jobId, { status: "applied" }),
        put(kit.jobId, { reviewState: "dismissed" }),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 201,
      ]);
      const stored = await findApplicationsOf(kit.users.userA.id);
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({
        status: "applied",
        reviewState: "dismissed",
      });
    });
  });

  describe("updating a record", () => {
    it("answers 200, keeps appliedAt after a withdrawal and moves only the changed fields", async () => {
      const appliedAt = hoursFrom(NOW, -3);
      const created = await insertApplication(kit.users.userA.id, kit.jobId, {
        status: "applied",
        reviewState: "dismissed",
        appliedAt,
        statusChangedAt: appliedAt,
        createdAt: hoursFrom(NOW, -5),
        updatedAt: appliedAt,
      });

      const { application } = await success(
        await put(kit.jobId, { status: "withdrew" }, { now: () => LATER }),
        200,
        putSchema,
      );

      expect(application).toEqual({
        jobId: kit.jobId,
        status: "withdrew",
        reviewState: "dismissed",
        appliedAt: appliedAt.toISOString(),
        statusChangedAt: LATER.toISOString(),
        createdAt: created.createdAt.toISOString(),
        updatedAt: LATER.toISOString(),
        jobClosed: false,
      });
      expect(await findApplicationsOf(kit.users.userA.id)).toHaveLength(1);
    });

    it("leaves statusChangedAt alone when only the review state changes", async () => {
      const earlier = hoursFrom(NOW, -3);
      await insertApplication(kit.users.userA.id, kit.jobId, {
        status: "applied",
        appliedAt: earlier,
        statusChangedAt: earlier,
        updatedAt: earlier,
      });

      const { application } = await success(
        await put(kit.jobId, { reviewState: "dismissed" }),
        200,
        putSchema,
      );

      expect(application).toMatchObject({
        status: "applied",
        reviewState: "dismissed",
        statusChangedAt: earlier.toISOString(),
        appliedAt: earlier.toISOString(),
        updatedAt: NOW.toISOString(),
      });
    });

    it("answers 200 and changes nothing for an empty body on an existing record", async () => {
      const earlier = hoursFrom(NOW, -3);
      await insertApplication(kit.users.userA.id, kit.jobId, {
        status: "applied",
        reviewState: "dismissed",
        appliedAt: earlier,
        statusChangedAt: earlier,
        updatedAt: earlier,
      });
      const before = await findApplication(kit.users.userA.id, kit.jobId);

      const { application } = await success(
        await put(kit.jobId, {}),
        200,
        putSchema,
      );

      expect(application).toMatchObject({
        status: "applied",
        reviewState: "dismissed",
      });
      expect(await findApplication(kit.users.userA.id, kit.jobId)).toEqual(
        before,
      );
    });
  });

  describe("rejections", () => {
    it("answers 404 JOB_NOT_FOUND for a job that does not exist and stores nothing", async () => {
      const body = await failure(
        await put(MISSING_ID, { status: "applied" }),
        404,
      );

      expect(body.error.code).toBe("JOB_NOT_FOUND");
      expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
    });

    it("answers 404 JOB_NOT_FOUND when the job is deleted between the existence check and the insert", async () => {
      const { PUT } = createApplicationHandlers({
        ...applicationDeps(kit, kit.users.userA.headers()),
        db: deletingJobBeforeInsert(testDb, kit.jobId),
      });

      const body = await failure(
        await PUT(
          applicationRequest(`/${kit.jobId}`, { method: "PUT", body: {} }),
          applicationContext(kit.jobId),
        ),
        404,
      );

      expect(body.error.code).toBe("JOB_NOT_FOUND");
      expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
    });

    it("answers 404 JOB_NOT_FOUND for a job id that is not a UUID", async () => {
      const body = await failure(await put(NOT_A_UUID, {}), 404);

      expect(body.error.code).toBe("JOB_NOT_FOUND");
    });

    const INVALID_BODIES: { problem: string; body: unknown; field: string }[] =
      [
        {
          problem: "an unknown status",
          body: { status: "not_applied" },
          field: "status",
        },
        {
          problem: "an unknown review state",
          body: { reviewState: "starred" },
          field: "reviewState",
        },
        { problem: "a numeric status", body: { status: 1 }, field: "status" },
        {
          problem: "an empty status",
          body: { status: "" },
          field: "status",
        },
        { problem: "a score field", body: { score: 90 }, field: "body" },
        {
          problem: "a finalScore field next to valid fields",
          body: { status: "applied", finalScore: 90 },
          field: "body",
        },
        {
          problem: "another user's id",
          body: { userId: "someone-else" },
          field: "body",
        },
        {
          problem: "a client-sent appliedAt",
          body: { status: "applied", appliedAt: "2020-01-01T00:00:00.000Z" },
          field: "body",
        },
        { problem: "an array body", body: [], field: "body" },
        { problem: "a null body", body: null, field: "body" },
      ];

    it.each(INVALID_BODIES)(
      "answers 422 INVALID_FIELD for $problem and stores nothing",
      async ({ body, field }) => {
        const parsed = await failure(await put(kit.jobId, body), 422);

        expect(parsed.error.code).toBe("INVALID_FIELD");
        expect(parsed.error.details?.map((detail) => detail.field)).toContain(
          field,
        );
        expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
      },
    );

    it("answers 422 and leaves an existing record unchanged", async () => {
      await insertApplication(kit.users.userA.id, kit.jobId, {
        status: "applied",
        appliedAt: NOW,
      });
      const before = await findApplication(kit.users.userA.id, kit.jobId);

      await failure(
        await put(kit.jobId, { status: "applied", score: 100 }),
        422,
      );

      expect(await findApplication(kit.users.userA.id, kit.jobId)).toEqual(
        before,
      );
    });

    it("answers 401 UNAUTHENTICATED for a signed-out visitor and stores nothing", async () => {
      const body = await failure(
        await put(kit.jobId, { status: "applied" }, { headers: signedOut() }),
        401,
      );

      expect(body.error.code).toBe("UNAUTHENTICATED");
      expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
    });

    it("answers 403 INVALID_ORIGIN for a cross-site request and stores nothing", async () => {
      const body = await failure(
        await put(
          kit.jobId,
          { status: "applied" },
          { origin: "https://evil.example" },
        ),
        403,
      );

      expect(body.error.code).toBe("INVALID_ORIGIN");
      expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
    });

    it("answers 400 INVALID_JSON for a body that is not JSON", async () => {
      const body = await failure(
        await put(kit.jobId, undefined, { rawBody: "{not json" }),
        400,
      );

      expect(body.error.code).toBe("INVALID_JSON");
    });

    it("answers 413 PAYLOAD_TOO_LARGE for a body over 8 KB and stores nothing", async () => {
      const body = await failure(
        await put(kit.jobId, { status: "n".repeat(MAX_BODY_BYTES + 1) }),
        413,
      );

      expect(body.error.code).toBe("PAYLOAD_TOO_LARGE");
      expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
    });
  });
});
