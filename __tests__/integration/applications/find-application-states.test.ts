import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { testDb } from "../db";
import { findApplicationStates } from "../../../lib/applications/find-application-states";
import {
  createJobs,
  insertApplication,
  startRouteKit,
  stopRouteKit,
  type RouteKit,
} from "./route-kit";

let kit: RouteKit;

beforeEach(async () => {
  kit = await startRouteKit();
});
afterEach(() => stopRouteKit(kit));

describe("application states for a set of jobs", () => {
  it("returns the caller's status and review state for each requested job", async () => {
    const [first, second, untouched] = [
      kit.jobId,
      ...(await createJobs(kit, 2)),
    ];
    await insertApplication(kit.users.userA.id, first, {
      status: "applied",
      reviewState: "saved",
    });
    await insertApplication(kit.users.userA.id, second, {
      reviewState: "dismissed",
    });

    const states = await findApplicationStates(testDb, kit.users.userA.id, [
      first,
      second,
      untouched,
    ]);

    expect(states).toEqual({
      [first]: { status: "applied", reviewState: "saved" },
      [second]: { status: "not_applied", reviewState: "dismissed" },
    });
  });

  it("never includes another user's records or jobs that were not requested", async () => {
    const [other] = await createJobs(kit, 1);
    await insertApplication(kit.users.userB.id, kit.jobId, {
      status: "applied",
    });
    await insertApplication(kit.users.userA.id, other, {
      reviewState: "saved",
    });

    expect(
      await findApplicationStates(testDb, kit.users.userA.id, [kit.jobId]),
    ).toEqual({});
  });

  it("returns nothing for an empty list", async () => {
    expect(await findApplicationStates(testDb, kit.users.userA.id, [])).toEqual(
      {},
    );
  });
});
