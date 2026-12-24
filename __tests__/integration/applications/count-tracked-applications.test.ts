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
    await insertApplication(userId, saved, { reviewState: "saved" });
    await insertApplication(userId, applied, { status: "applied" });
    await insertApplication(userId, dismissedApplied, {
      status: "applied",
      reviewState: "dismissed",
    });
    await insertApplication(userId, rejected, {
      status: "company_rejected",
      reviewState: "saved",
    });
    await insertApplication(userId, withdrew, { status: "user_withdrew" });
    await insertApplication(userId, opened, { reviewState: "opened" });
    await insertApplication(userId, dismissed, { reviewState: "dismissed" });
    await insertApplication(kit.users.userB.id, saved, {
      status: "applied",
    });

    await expect(countTrackedApplications(testDb, userId)).resolves.toEqual({
      all: 5,
      not_applied: 1,
      applied: 2,
      user_withdrew: 1,
      company_rejected: 1,
    });
  });

  it("counts zero for every status when nothing is tracked", async () => {
    await expect(
      countTrackedApplications(testDb, kit.users.userA.id),
    ).resolves.toEqual({
      all: 0,
      not_applied: 0,
      applied: 0,
      user_withdrew: 0,
      company_rejected: 0,
    });
  });
});
