import { describe, expect, it } from "vitest";
import {
  APPLICATION_STATUSES,
  REVIEW_STATES,
  applyApplicationChange,
  type ApplicationState,
  type ApplicationStatus,
  type ReviewState,
} from "@/lib/domain/application-transitions";

const NOW = new Date("2026-12-22T09:00:00.000Z");
const EARLIER = new Date("2026-12-01T09:00:00.000Z");
const ORIGINAL_APPLIED_AT = new Date("2026-12-10T09:00:00.000Z");

function stateWith(overrides: Partial<ApplicationState>): ApplicationState {
  return {
    status: "not_applied",
    reviewState: "opened",
    appliedAt: null,
    statusChangedAt: EARLIER,
    ...overrides,
  };
}

function statusPairs(): [ApplicationStatus, ApplicationStatus][] {
  const pairs: [ApplicationStatus, ApplicationStatus][] = [];
  for (const from of APPLICATION_STATUSES) {
    for (const to of APPLICATION_STATUSES) {
      pairs.push([from, to]);
    }
  }
  return pairs;
}

function reviewStatePairs(): [ReviewState, ReviewState][] {
  const pairs: [ReviewState, ReviewState][] = [];
  for (const from of REVIEW_STATES) {
    for (const to of REVIEW_STATES) {
      pairs.push([from, to]);
    }
  }
  return pairs;
}

describe("application vocabulary", () => {
  it("lists the application statuses and review states", () => {
    expect(APPLICATION_STATUSES).toEqual([
      "not_applied",
      "applied",
      "user_withdrew",
      "company_rejected",
    ]);
    expect(REVIEW_STATES).toEqual(["opened", "saved", "dismissed"]);
  });
});

describe("applyApplicationChange for a new record", () => {
  it("defaults to not applied and opened with no applied date", () => {
    expect(applyApplicationChange(null, {}, NOW)).toEqual({
      status: "not_applied",
      reviewState: "opened",
      appliedAt: null,
      statusChangedAt: NOW,
    });
  });

  it("keeps the defaults for the other field when only the review state is given", () => {
    expect(applyApplicationChange(null, { reviewState: "saved" }, NOW)).toEqual(
      {
        status: "not_applied",
        reviewState: "saved",
        appliedAt: null,
        statusChangedAt: NOW,
      },
    );
  });

  it("sets the applied date when the first status is applied", () => {
    expect(applyApplicationChange(null, { status: "applied" }, NOW)).toEqual({
      status: "applied",
      reviewState: "opened",
      appliedAt: NOW,
      statusChangedAt: NOW,
    });
  });

  it.each(["user_withdrew", "company_rejected"] as const)(
    "starts with the %s status without an applied date",
    (status) => {
      expect(applyApplicationChange(null, { status }, NOW)).toMatchObject({
        status,
        appliedAt: null,
        statusChangedAt: NOW,
      });
    },
  );

  it("applies a status and a review state given together", () => {
    expect(
      applyApplicationChange(
        null,
        { status: "applied", reviewState: "saved" },
        NOW,
      ),
    ).toEqual({
      status: "applied",
      reviewState: "saved",
      appliedAt: NOW,
      statusChangedAt: NOW,
    });
  });
});

describe("applyApplicationChange status", () => {
  describe.each(statusPairs())("from %s to %s", (from, to) => {
    const current = stateWith({
      status: from,
      appliedAt: from === "applied" ? ORIGINAL_APPLIED_AT : null,
    });

    it("sets the new status", () => {
      expect(applyApplicationChange(current, { status: to }, NOW).status).toBe(
        to,
      );
    });

    it("moves the status change time only when the status differs", () => {
      const next = applyApplicationChange(current, { status: to }, NOW);

      expect(next.statusChangedAt).toEqual(from === to ? EARLIER : NOW);
    });

    it("leaves the review state alone", () => {
      const next = applyApplicationChange(
        { ...current, reviewState: "saved" },
        { status: to },
        NOW,
      );

      expect(next.reviewState).toBe("saved");
    });
  });

  describe("applied date", () => {
    it.each(["not_applied", "user_withdrew", "company_rejected"] as const)(
      "is set to now when the status changes from %s to applied",
      (from) => {
        const next = applyApplicationChange(
          stateWith({ status: from }),
          { status: "applied" },
          NOW,
        );

        expect(next.appliedAt).toEqual(NOW);
      },
    );

    it("is set again when an applied record that was withdrawn is applied once more", () => {
      const withdrawn = stateWith({
        status: "user_withdrew",
        appliedAt: ORIGINAL_APPLIED_AT,
      });

      const next = applyApplicationChange(
        withdrawn,
        { status: "applied" },
        NOW,
      );

      expect(next.appliedAt).toEqual(NOW);
    });

    it("is kept when the status is applied again", () => {
      const applied = stateWith({
        status: "applied",
        appliedAt: ORIGINAL_APPLIED_AT,
      });

      const next = applyApplicationChange(applied, { status: "applied" }, NOW);

      expect(next.appliedAt).toEqual(ORIGINAL_APPLIED_AT);
    });

    it.each(["not_applied", "user_withdrew", "company_rejected"] as const)(
      "is kept when an applied record moves to %s",
      (to) => {
        const applied = stateWith({
          status: "applied",
          appliedAt: ORIGINAL_APPLIED_AT,
        });

        const next = applyApplicationChange(applied, { status: to }, NOW);

        expect(next.appliedAt).toEqual(ORIGINAL_APPLIED_AT);
      },
    );

    it.each(
      statusPairs().filter(
        ([, to]) => to !== "applied" && to !== "not_applied",
      ),
    )(
      "stays empty for a record that never applied when moving from %s to %s",
      (from, to) => {
        const next = applyApplicationChange(
          stateWith({ status: from }),
          { status: to },
          NOW,
        );

        expect(next.appliedAt).toBeNull();
      },
    );
  });
});

describe("applyApplicationChange review state", () => {
  describe.each(reviewStatePairs())("from %s to %s", (from, to) => {
    const current = stateWith({
      reviewState: from,
      status: "applied",
      appliedAt: ORIGINAL_APPLIED_AT,
    });

    it("sets the new review state", () => {
      const next = applyApplicationChange(current, { reviewState: to }, NOW);

      expect(next.reviewState).toBe(to);
    });

    it("leaves the status, applied date and status change time alone", () => {
      const next = applyApplicationChange(current, { reviewState: to }, NOW);

      expect(next).toMatchObject({
        status: "applied",
        appliedAt: ORIGINAL_APPLIED_AT,
        statusChangedAt: EARLIER,
      });
    });
  });

  it.each(["saved", "dismissed"] as const)(
    "undoes %s back to opened",
    (reviewState) => {
      const next = applyApplicationChange(
        stateWith({ reviewState }),
        { reviewState: "opened" },
        NOW,
      );

      expect(next.reviewState).toBe("opened");
    },
  );
});

describe("applyApplicationChange", () => {
  it("returns the same values when the change is empty", () => {
    const current = stateWith({
      status: "applied",
      reviewState: "saved",
      appliedAt: ORIGINAL_APPLIED_AT,
    });

    expect(applyApplicationChange(current, {}, NOW)).toEqual(current);
  });

  it("changes a status and a review state given together", () => {
    const next = applyApplicationChange(
      stateWith({ reviewState: "saved" }),
      { status: "applied", reviewState: "dismissed" },
      NOW,
    );

    expect(next).toEqual({
      status: "applied",
      reviewState: "dismissed",
      appliedAt: NOW,
      statusChangedAt: NOW,
    });
  });

  it("does not modify the record it was given", () => {
    const current = stateWith({});
    const snapshot = { ...current };

    applyApplicationChange(
      current,
      { status: "applied", reviewState: "saved" },
      NOW,
    );

    expect(current).toEqual(snapshot);
  });
});
