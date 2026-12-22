import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { createImportSavedJobsHandler } from "../../../lib/applications/import-saved-jobs-route";
import { BASE_URL } from "../auth/auth-harness";
import { endConnection } from "../db";
import { MISSING_ID, NOW, hoursFrom } from "../db/search-run-fixtures";
import {
  MAX_BODY_BYTES,
  applicationDeps,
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

const IMPORT_URL = `${BASE_URL}/api/imports/saved-jobs`;
const MAX_IMPORT_IDS = 200;
const EVIL_ORIGIN = "https://evil.example";

const importSchema = z.object({
  imported: z.number(),
  alreadySaved: z.number(),
  ignored: z.number(),
});

type ImportOptions = {
  headers?: Headers;
  origin?: string;
  rawBody?: string;
  now?: () => Date;
};

describe("POST /api/imports/saved-jobs", () => {
  let kit: RouteKit;
  let jobIds: string[];

  beforeEach(async () => {
    kit = await startRouteKit();
    jobIds = await createJobs(kit, 3);
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  function importJobs(
    body: unknown,
    {
      headers = kit.users.userA.headers(),
      origin = BASE_URL,
      rawBody,
      now = () => NOW,
    }: ImportOptions = {},
  ) {
    const POST = createImportSavedJobsHandler(
      applicationDeps(kit, headers, now),
    );
    return POST(
      new Request(IMPORT_URL, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: rawBody ?? JSON.stringify(body),
      }),
    );
  }

  async function imported(body: unknown, options?: ImportOptions) {
    return success(await importJobs(body, options), 200, importSchema);
  }

  it("creates a saved, not-applied application for each known job and reports the counts", async () => {
    const result = await imported({ jobIds: [jobIds[0], jobIds[1]] });

    expect(result).toEqual({ imported: 2, alreadySaved: 0, ignored: 0 });
    const records = await findApplicationsOf(kit.users.userA.id);
    expect(records.map(({ jobId }) => jobId).sort()).toEqual(
      [jobIds[0], jobIds[1]].sort(),
    );
    for (const record of records) {
      expect(record).toMatchObject({
        status: "not_applied",
        reviewState: "saved",
        appliedAt: null,
      });
    }
  });

  it("creates one application per job when the same import is sent twice", async () => {
    await imported({ jobIds: [jobIds[0]] });
    const second = await imported({ jobIds: [jobIds[0]] });

    expect(second).toEqual({ imported: 0, alreadySaved: 1, ignored: 0 });
    expect(await findApplicationsOf(kit.users.userA.id)).toHaveLength(1);
  });

  it("counts a job listed twice in one request once", async () => {
    const result = await imported({ jobIds: [jobIds[0], jobIds[0]] });

    expect(result).toEqual({ imported: 1, alreadySaved: 0, ignored: 0 });
    expect(await findApplicationsOf(kit.users.userA.id)).toHaveLength(1);
  });

  it("never changes an existing status or review state", async () => {
    const earlier = hoursFrom(NOW, -48);
    await insertApplication(kit.users.userA.id, jobIds[0], {
      status: "applied",
      reviewState: "dismissed",
      appliedAt: earlier,
      statusChangedAt: earlier,
      updatedAt: earlier,
    });
    await insertApplication(kit.users.userA.id, jobIds[1], {
      reviewState: "opened",
    });

    const result = await imported({ jobIds: [jobIds[0], jobIds[1]] });

    expect(result).toEqual({ imported: 0, alreadySaved: 2, ignored: 0 });
    expect(await findApplication(kit.users.userA.id, jobIds[0])).toMatchObject({
      status: "applied",
      reviewState: "dismissed",
      appliedAt: earlier,
      updatedAt: earlier,
    });
    expect(await findApplication(kit.users.userA.id, jobIds[1])).toMatchObject({
      status: "not_applied",
      reviewState: "opened",
    });
  });

  it("reports unknown and malformed job IDs as ignored and imports the rest", async () => {
    const result = await imported({
      jobIds: [jobIds[0], MISSING_ID, "not-a-uuid"],
    });

    expect(result).toEqual({ imported: 1, alreadySaved: 0, ignored: 2 });
    expect(await findApplicationsOf(kit.users.userA.id)).toHaveLength(1);
  });

  it("accepts exactly 200 job IDs", async () => {
    const ids = Array.from(
      { length: MAX_IMPORT_IDS },
      (_, index) =>
        `${MISSING_ID.slice(0, -4)}${String(index).padStart(4, "0")}`,
    );

    const result = await imported({ jobIds: ids });

    expect(result).toEqual({ imported: 0, alreadySaved: 0, ignored: 200 });
  });

  it("rejects more than 200 job IDs with a field error and imports nothing", async () => {
    const ids = Array.from(
      { length: MAX_IMPORT_IDS + 1 },
      (_, index) =>
        `${jobIds[0].slice(0, -4)}${String(index).padStart(4, "0")}`,
    );

    const response = await failure(await importJobs({ jobIds: ids }), 422);

    expect(response.error.code).toBe("INVALID_FIELD");
    expect(response.error.details?.map(({ field }) => field)).toContain(
      "jobIds",
    );
    expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
  });

  it.each([
    ["a missing jobIds list", {}],
    [
      "jobIds that is not a list",
      { jobIds: "10000000-0000-4000-8000-000000000001" },
    ],
    ["a non-string job ID", { jobIds: [42] }],
    ["an unknown field", { jobIds: [], status: "applied" }],
  ])("rejects %s with 422", async (_name, body) => {
    const response = await failure(await importJobs(body), 422);

    expect(response.error.code).toBe("INVALID_FIELD");
  });

  it("rejects a body that is not JSON and one that is too large", async () => {
    expect(
      (await failure(await importJobs(null, { rawBody: "{nope" }), 400)).error
        .code,
    ).toBe("INVALID_JSON");
    expect(
      (
        await failure(
          await importJobs(null, { rawBody: "x".repeat(MAX_BODY_BYTES + 1) }),
          413,
        )
      ).error.code,
    ).toBe("PAYLOAD_TOO_LARGE");
  });

  it("only creates records for the caller", async () => {
    await insertApplication(kit.users.userB.id, jobIds[0], {
      status: "applied",
    });

    await imported({ jobIds: [jobIds[0], jobIds[1]] });

    expect(await findApplicationsOf(kit.users.userA.id)).toHaveLength(2);
    const others = await findApplicationsOf(kit.users.userB.id);
    expect(others).toHaveLength(1);
    expect(others[0]).toMatchObject({ jobId: jobIds[0], status: "applied" });
  });

  it("refuses a signed-out request", async () => {
    const response = await failure(
      await importJobs({ jobIds: [jobIds[0]] }, { headers: signedOut() }),
      401,
    );

    expect(response.error.code).toBe("UNAUTHENTICATED");
    expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
  });

  it("refuses a request that did not come from BuzzScout", async () => {
    const response = await failure(
      await importJobs({ jobIds: [jobIds[0]] }, { origin: EVIL_ORIGIN }),
      403,
    );

    expect(response.error.code).toBe("INVALID_ORIGIN");
    expect(await findApplicationsOf(kit.users.userA.id)).toEqual([]);
  });
});
