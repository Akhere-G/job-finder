import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { createApplicationsListHandler } from "../../../lib/applications/applications-routes";
import { endConnection } from "../db";
import { NOW, minutesFrom } from "../db/search-run-fixtures";
import {
  applicationDeps,
  applicationRequest,
  createJobs,
  failure,
  insertApplication,
  listedApplicationSchema,
  startRouteKit,
  stopRouteKit,
  success,
  touchApplication,
  type RouteKit,
} from "./route-kit";

const listSchema = z.object({
  applications: z.array(listedApplicationSchema),
  nextCursor: z.string().nullable(),
});

describe("GET /api/applications?tracked=true", () => {
  let kit: RouteKit;
  let jobIds: string[];

  beforeEach(async () => {
    kit = await startRouteKit();
    jobIds = await createJobs(kit, 6);
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  function list(query: string, headers = kit.users.userA.headers()) {
    const GET = createApplicationsListHandler(applicationDeps(kit, headers));
    return GET(applicationRequest(query));
  }

  async function listedJobIds(query: string) {
    const page = await success(await list(query), 200, listSchema);
    return page.applications.map(({ jobId }) => jobId).sort();
  }

  async function seedMixedRecords(userId: string) {
    const [saved, applied, dismissedOnly, openedOnly, dismissedApplied, both] =
      jobIds;
    await insertApplication(userId, saved, { reviewState: "saved" });
    await insertApplication(userId, applied, { status: "applied" });
    await insertApplication(userId, dismissedOnly, {
      reviewState: "dismissed",
    });
    await insertApplication(userId, openedOnly, { reviewState: "opened" });
    await insertApplication(userId, dismissedApplied, {
      status: "applied",
      reviewState: "dismissed",
    });
    await insertApplication(userId, both, {
      status: "company_rejected",
      reviewState: "saved",
    });
    return {
      saved,
      applied,
      dismissedOnly,
      openedOnly,
      dismissedApplied,
      both,
    };
  }

  it("lists saved records and records with a status, and leaves out dismissed-only and opened-only ones", async () => {
    const ids = await seedMixedRecords(kit.users.userA.id);

    expect(await listedJobIds("?tracked=true")).toEqual(
      [ids.saved, ids.applied, ids.dismissedApplied, ids.both].sort(),
    );
  });

  it("lists every record when tracked is not asked for", async () => {
    await seedMixedRecords(kit.users.userA.id);

    expect(await listedJobIds("")).toHaveLength(6);
  });

  it("narrows the tracked records to one status", async () => {
    const ids = await seedMixedRecords(kit.users.userA.id);

    expect(await listedJobIds("?tracked=true&status=applied")).toEqual(
      [ids.applied, ids.dismissedApplied].sort(),
    );
    expect(await listedJobIds("?tracked=true&status=not_applied")).toEqual([
      ids.saved,
    ]);
  });

  it("pages through the tracked records without repeating or skipping one", async () => {
    const ids = await seedMixedRecords(kit.users.userA.id);
    const tracked = [ids.saved, ids.applied, ids.dismissedApplied, ids.both];
    for (const [index, jobId] of tracked.entries()) {
      await touchApplication(
        kit.users.userA.id,
        jobId,
        minutesFrom(NOW, index),
      );
    }

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const query: string =
        "?tracked=true&limit=3" +
        (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "");
      const page = await success(await list(query), 200, listSchema);
      seen.push(...page.applications.map(({ jobId }) => jobId));
      cursor = page.nextCursor;
    } while (cursor);

    expect([...seen].sort()).toEqual([...tracked].sort());
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("never lists another user's records", async () => {
    await insertApplication(kit.users.userB.id, jobIds[0], {
      reviewState: "saved",
    });
    await insertApplication(kit.users.userA.id, jobIds[1], {
      reviewState: "saved",
    });

    expect(await listedJobIds("?tracked=true")).toEqual([jobIds[1]]);
  });

  it("rejects a tracked value other than true with a field error", async () => {
    const response = await failure(await list("?tracked=maybe"), 422);

    expect(response.error.code).toBe("INVALID_FIELD");
    expect(response.error.details?.map(({ field }) => field)).toContain(
      "tracked",
    );
  });
});
