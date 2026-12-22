import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { createApplicationHandlers } from "../../../lib/applications/applications-routes";
import { endConnection } from "../db";
import { MISSING_ID } from "../db/search-run-fixtures";
import {
  NOT_A_UUID,
  applicationContext,
  applicationDeps,
  applicationRequest,
  createJobs,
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

const deletedSchema = z.object({ jobId: z.uuid() });

describe("DELETE /api/applications/:jobId", () => {
  let kit: RouteKit;

  beforeEach(async () => {
    kit = await startRouteKit();
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  function remove(
    jobId: string,
    headers: Headers = kit.users.userA.headers(),
    origin?: string,
  ) {
    const { DELETE } = createApplicationHandlers(applicationDeps(kit, headers));
    return DELETE(
      applicationRequest(`/${jobId}`, { method: "DELETE", origin }),
      applicationContext(jobId),
    );
  }

  it("removes the caller's record, answers 200 with the job id and then answers 404", async () => {
    await insertApplication(kit.users.userA.id, kit.jobId, {
      status: "applied",
      appliedAt: new Date("2026-12-21T10:00:00.000Z"),
    });

    const { jobId } = await success(
      await remove(kit.jobId),
      200,
      deletedSchema,
    );
    const again = await failure(await remove(kit.jobId), 404);

    expect(jobId).toBe(kit.jobId);
    expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
    expect(again.error.code).toBe("APPLICATION_NOT_FOUND");
  });

  it("removes only the record for that job", async () => {
    const [other] = await createJobs(kit, 1);
    await insertApplication(kit.users.userA.id, kit.jobId);
    await insertApplication(kit.users.userA.id, other);

    await success(await remove(kit.jobId), 200, deletedSchema);

    expect(await findApplication(kit.users.userA.id, other)).toBeDefined();
  });

  it.each([
    { problem: "a job without a record", jobId: () => kit.jobId },
    { problem: "a job id that does not exist", jobId: () => MISSING_ID },
    { problem: "a job id that is not a UUID", jobId: () => NOT_A_UUID },
  ])("answers 404 APPLICATION_NOT_FOUND for $problem", async ({ jobId }) => {
    const body = await failure(await remove(jobId()), 404);

    expect(body.error.code).toBe("APPLICATION_NOT_FOUND");
  });

  it("answers 401 UNAUTHENTICATED for a signed-out visitor and deletes nothing", async () => {
    await insertApplication(kit.users.userA.id, kit.jobId);

    const body = await failure(await remove(kit.jobId, signedOut()), 401);

    expect(body.error.code).toBe("UNAUTHENTICATED");
    expect(await findApplicationsOf(kit.users.userA.id)).toHaveLength(1);
  });

  it("answers 403 INVALID_ORIGIN for a cross-site request and deletes nothing", async () => {
    await insertApplication(kit.users.userA.id, kit.jobId);

    const body = await failure(
      await remove(
        kit.jobId,
        kit.users.userA.headers(),
        "https://evil.example",
      ),
      403,
    );

    expect(body.error.code).toBe("INVALID_ORIGIN");
    expect(await findApplicationsOf(kit.users.userA.id)).toHaveLength(1);
  });
});
