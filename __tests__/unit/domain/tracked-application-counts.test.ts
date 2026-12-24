import { describe, expect, it } from "vitest";
import {
  type TrackedApplicationCounts,
  updateTrackedCounts,
} from "@/lib/domain/tracked-application-counts";

const counts: TrackedApplicationCounts = {
  all: 4,
  not_applied: 1,
  applied: 2,
  user_withdrew: 0,
  company_rejected: 1,
};

describe("updateTrackedCounts", () => {
  it("moves a tracked record between statuses", () => {
    expect(
      updateTrackedCounts(
        counts,
        { status: "applied", reviewState: "opened" },
        { status: "company_rejected", reviewState: "opened" },
      ),
    ).toEqual({ ...counts, applied: 1, company_rejected: 2 });
  });

  it("counts a record once it becomes tracked", () => {
    expect(
      updateTrackedCounts(
        counts,
        { status: "not_applied", reviewState: "opened" },
        { status: "applied", reviewState: "opened" },
      ),
    ).toEqual({ ...counts, all: 5, applied: 3 });
  });

  it("stops counting a record that is no longer tracked", () => {
    expect(
      updateTrackedCounts(
        counts,
        { status: "applied", reviewState: "dismissed" },
        { status: "not_applied", reviewState: "dismissed" },
      ),
    ).toEqual({ ...counts, all: 3, applied: 1 });
  });
});
