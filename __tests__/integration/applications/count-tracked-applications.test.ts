import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { countTrackedApplications } from "../../../lib/applications/application-queries";
import { endConnection, testDb } from "../db";
import {
  createJobs,
  insertApplication,
  startRouteKit,
  stopRouteKit,
  type RouteKit,
} from "./route-kit";

describe("tracked application counts", () => {
  let kit: RouteKit;
  let jobIds: string[];

  beforeEach(async () => {
    kit = await startRouteKit();
    jobIds = await createJobs(kit, 7);
  });

  afterEach(() => stopRouteKit(kit));

  afterAll(endConnection);

  it("counts the caller's tracked records by status, matching the tracker's rows", async () => {
    const userId = kit.users.userA.id;
    const [
      saved,
      applied,
      dismissedApplied,
      rejected,
      withdrew,
      opened,
      dismissed,
    ] = jobIds;
    await insertApplication(userId, saved, { status: "saved" });
    await insertApplication(userId, applied, { status: "applied" });
    await insertApplication(userId, dismissedApplied, {
      status: "applied",
      reviewState: "dismissed",
    });
    await insertApplication(userId, rejected, {
      status: "rejected",
    });
    await insertApplication(userId, withdrew, { status: "withdrew" });
    await insertApplication(userId, opened, { reviewState: "opened" });
    await insertApplication(userId, dismissed, { reviewState: "dismissed" });
    await insertApplication(kit.users.userB.id, saved, {
      status: "applied",
    });

    await expect(countTrackedApplications(testDb, userId)).resolves.toEqual({
      all: 5,
      saved: 1,
      applied: 2,
      interviewing: 0,
      withdrew: 1,
      rejected: 1,
      hired: 0,
      dismissed: 2,
    });
  });
});
