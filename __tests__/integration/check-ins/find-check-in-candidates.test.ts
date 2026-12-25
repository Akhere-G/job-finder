import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { testDb } from "../db";
import { NOW, createJob } from "../db/search-run-fixtures";
import { findCheckInCandidates } from "../../../lib/check-ins/find-check-in-candidates";
import {
  createJobs,
  insertApplication,
  startRouteKit,
  stopRouteKit,
  type RouteKit,
} from "../applications/route-kit";

const DAY_MS = 24 * 60 * 60 * 1000;
const SECOND_MS = 1000;

function daysAgo(days: number, extraMs = 0): Date {
  return new Date(NOW.getTime() - days * DAY_MS + extraMs);
}

let kit: RouteKit;

beforeEach(async () => {
  kit = await startRouteKit();
});
afterEach(() => stopRouteKit(kit));

async function candidateIds(userId: string): Promise<string[]> {
  const candidates = await findCheckInCandidates(testDb, userId, NOW);
  return candidates.map(({ jobId }) => jobId);
}

describe("check-in candidates", () => {
  it("asks about applied jobs from 14 days and interviews from 10 days, not a second earlier", async () => {
    const userId = kit.users.userA.id;
    const [appliedEdge, appliedEarly, interviewEdge, interviewEarly] =
      await createJobs(kit, 4);
    await insertApplication(userId, appliedEdge, {
      status: "applied",
      statusChangedAt: daysAgo(14),
    });
    await insertApplication(userId, appliedEarly, {
      status: "applied",
      statusChangedAt: daysAgo(14, SECOND_MS),
    });
    await insertApplication(userId, interviewEdge, {
      status: "interviewing",
      statusChangedAt: daysAgo(10),
    });
    await insertApplication(userId, interviewEarly, {
      status: "interviewing",
      statusChangedAt: daysAgo(10, SECOND_MS),
    });

    expect(await candidateIds(userId)).toEqual([appliedEdge, interviewEdge]);
  });

  it("skips jobs asked about within the last 14 days", async () => {
    const userId = kit.users.userA.id;
    const [askedLongAgo, askedRecently] = await createJobs(kit, 2);
    await insertApplication(userId, askedLongAgo, {
      status: "applied",
      statusChangedAt: daysAgo(30),
      lastCheckInAt: daysAgo(14),
    });
    await insertApplication(userId, askedRecently, {
      status: "applied",
      statusChangedAt: daysAgo(30),
      lastCheckInAt: daysAgo(14, SECOND_MS),
    });

    expect(await candidateIds(userId)).toEqual([askedLongAgo]);
  });

  it("returns at most three, oldest change first, other statuses left out, closed roles kept", async () => {
    const userId = kit.users.userA.id;
    const closed = await createJob(kit.boardId, {
      title: "Closed role",
      closedAt: daysAgo(1),
    });
    const [newest, oldest, middle, fourth, saved, rejected] = await createJobs(
      kit,
      6,
    );
    await insertApplication(userId, newest, {
      status: "applied",
      statusChangedAt: daysAgo(15),
    });
    await insertApplication(userId, oldest, {
      status: "interviewing",
      statusChangedAt: daysAgo(40),
    });
    await insertApplication(userId, closed.id, {
      status: "applied",
      statusChangedAt: daysAgo(30),
    });
    await insertApplication(userId, middle, {
      status: "applied",
      statusChangedAt: daysAgo(20),
    });
    await insertApplication(userId, fourth, {
      status: "applied",
      statusChangedAt: daysAgo(16),
    });
    await insertApplication(userId, saved, {
      status: "saved",
      statusChangedAt: daysAgo(60),
    });
    await insertApplication(userId, rejected, {
      status: "rejected",
      statusChangedAt: daysAgo(60),
    });

    const candidates = await findCheckInCandidates(testDb, userId, NOW);

    expect(candidates.map(({ jobId }) => jobId)).toEqual([
      oldest,
      closed.id,
      middle,
    ]);
    expect(candidates[1]).toMatchObject({
      title: "Closed role",
      status: "applied",
      statusChangedAt: daysAgo(30),
    });
    expect(candidates[1].company.name).toEqual(expect.any(String));
  });

  it("never returns another user's records", async () => {
    await insertApplication(kit.users.userB.id, kit.jobId, {
      status: "applied",
      statusChangedAt: daysAgo(30),
    });

    expect(await candidateIds(kit.users.userA.id)).toEqual([]);
  });
});
