import { describe, expect, it } from "vitest";
import {
  type TrackedApplicationCounts,
  updateTrackedCounts,
} from "@/lib/domain/tracked-application-counts";

const counts: TrackedApplicationCounts = {
  all: 4,
  saved: 1,
  applied: 2,
  interviewing: 0,
  withdrew: 0,
  rejected: 1,
  hired: 0,
  dismissed: 1,
};

describe("updateTrackedCounts", () => {
  it("moves a tracked record between statuses", () => {
    expect(
      updateTrackedCounts(
        counts,
        { status: "applied", reviewState: "opened" },
        { status: "interviewing", reviewState: "opened" },
      ),
    ).toEqual({ ...counts, applied: 1, interviewing: 1 });
  });

  it("counts a record once it has a status", () => {
    expect(
      updateTrackedCounts(
        counts,
        { status: null, reviewState: "opened" },
        { status: "saved", reviewState: "opened" },
      ),
    ).toEqual({ ...counts, all: 5, saved: 2 });
  });

  it("stops counting a record whose status is cleared", () => {
    expect(
      updateTrackedCounts(
        counts,
        { status: "saved", reviewState: "opened" },
        { status: null, reviewState: "opened" },
      ),
    ).toEqual({ ...counts, all: 3, saved: 0 });
  });

  it("counts a record marked not for me", () => {
    expect(
      updateTrackedCounts(
        counts,
        { status: null, reviewState: "opened" },
        { status: null, reviewState: "dismissed" },
      ),
    ).toEqual({ ...counts, dismissed: 2 });
  });
});
