import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import {
  createApplicationHandlers,
  createApplicationsListHandler,
} from "../../../lib/applications/applications-routes";
import { endConnection } from "../db";
import {
  applicationContext,
  applicationDeps,
  applicationRequest,
  applicationSchema,
  failure,
  findApplication,
  findApplicationsOf,
  insertApplication,
  listedApplicationSchema,
  startRouteKit,
  stopRouteKit,
  success,
  type RouteKit,
} from "./route-kit";

const listSchema = z.object({
  applications: z.array(listedApplicationSchema),
  nextCursor: z.string().nullable(),
});

describe("applications routes isolate people", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  function handlersFor(headers: Headers) {
    return createApplicationHandlers(applicationDeps(kit, headers));
  }

  it("GET never lists another person's records, filtered or not", async () => {
    const { userA, userB } = kit.users;
    await insertApplication(userA.id, kit.jobId, {
      status: "applied",
      reviewState: "dismissed",
    });
    const GET = createApplicationsListHandler(
      applicationDeps(kit, userB.headers()),
    );

    for (const query of [
      "",
      "?status=applied",
      "?reviewState=dismissed",
      "?tracked=true",
    ]) {
      const page = await success(
        await GET(applicationRequest(query)),
        200,
        listSchema,
      );
      expect(page).toEqual({ applications: [], nextCursor: null });
    }
  });

  it("PUT by user B creates only B's record and leaves A's record untouched", async () => {
    const { userA, userB } = kit.users;
    const appliedAt = new Date("2026-12-21T09:00:00.000Z");
    await insertApplication(userA.id, kit.jobId, {
      status: "applied",
      reviewState: "dismissed",
      appliedAt,
      statusChangedAt: appliedAt,
      updatedAt: appliedAt,
    });
    const before = await findApplication(userA.id, kit.jobId);

    const response = await handlersFor(userB.headers()).PUT(
      applicationRequest(`/${kit.jobId}`, {
        method: "PUT",
        body: { reviewState: "dismissed" },
      }),
      applicationContext(kit.jobId),
    );

    const { application } = await success(
      response,
      201,
      z.object({ application: applicationSchema }),
    );
    expect(application).toMatchObject({
      status: null,
      reviewState: "dismissed",
      appliedAt: null,
    });
    expect(await findApplication(userA.id, kit.jobId)).toEqual(before);
    expect(await findApplicationsOf(userB.id)).toHaveLength(1);
  });

  it("DELETE by user B answers 404 for A's record and A's record survives", async () => {
    const { userA, userB } = kit.users;
    await insertApplication(userA.id, kit.jobId, { status: "applied" });
    const before = await findApplication(userA.id, kit.jobId);

    const body = await failure(
      await handlersFor(userB.headers()).DELETE(
        applicationRequest(`/${kit.jobId}`, { method: "DELETE" }),
        applicationContext(kit.jobId),
      ),
      404,
    );

    expect(body.error.code).toBe("APPLICATION_NOT_FOUND");
    expect(await findApplication(userA.id, kit.jobId)).toEqual(before);
  });

  it("DELETE by user B removes B's own record for the same job and keeps A's", async () => {
    const { userA, userB } = kit.users;
    await insertApplication(userA.id, kit.jobId);
    await insertApplication(userB.id, kit.jobId);

    await success(
      await handlersFor(userB.headers()).DELETE(
        applicationRequest(`/${kit.jobId}`, { method: "DELETE" }),
        applicationContext(kit.jobId),
      ),
      200,
      z.object({ jobId: z.uuid() }),
    );

    expect(await findApplicationsOf(userB.id)).toEqual([]);
    expect(await findApplicationsOf(userA.id)).toHaveLength(1);
  });
});
