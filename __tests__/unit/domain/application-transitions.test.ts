import { describe, expect, it } from "vitest";
import {
  APPLICATION_STATUSES,
  REVIEW_STATES,
  applyApplicationChange,
  type ApplicationState,
  type ApplicationStatus,
} from "@/lib/domain/application-transitions";

const NOW = new Date("2026-12-22T09:00:00.000Z");
const EARLIER = new Date("2026-12-01T09:00:00.000Z");
const ORIGINAL_APPLIED_AT = new Date("2026-12-10T09:00:00.000Z");

const APPLIED_OR_LATER = [
  "applied",
  "interviewing",
  "withdrew",
  "rejected",
  "hired",
] as const;

function stateWith(overrides: Partial<ApplicationState>): ApplicationState {
  return {
    status: null,
    reviewState: "opened",
    appliedAt: null,
    statusChangedAt: EARLIER,
    ...overrides,
  };
}

function statusPairs(): [ApplicationStatus | null, ApplicationStatus | null][] {
  const values = [null, ...APPLICATION_STATUSES];
  const pairs: [ApplicationStatus | null, ApplicationStatus | null][] = [];
  for (const from of values) {
    for (const to of values) {
      pairs.push([from, to]);
    }
  }
  return pairs;
}

describe("application vocabulary", () => {
  it("lists the application statuses and review states", () => {
    expect(APPLICATION_STATUSES).toEqual([
      "saved",
      "applied",
      "interviewing",
      "withdrew",
      "rejected",
      "hired",
    ]);
    expect(REVIEW_STATES).toEqual(["opened", "dismissed"]);
  });
});

describe("applyApplicationChange for a new record", () => {
  it("starts untracked and opened with no applied date", () => {
    expect(applyApplicationChange(null, {}, NOW)).toEqual({
      status: null,
      reviewState: "opened",
      appliedAt: null,
      statusChangedAt: NOW,
    });
  });

  it("saves a job without an applied date", () => {
    expect(applyApplicationChange(null, { status: "saved" }, NOW)).toEqual({
      status: "saved",
      reviewState: "opened",
      appliedAt: null,
      statusChangedAt: NOW,
    });
  });

  it.each(APPLIED_OR_LATER)(
    "sets the applied date when the first status is %s",
    (status) => {
      expect(applyApplicationChange(null, { status }, NOW)).toMatchObject({
        status,
        appliedAt: NOW,
      });
    },
  );
});

describe("applyApplicationChange status", () => {
  describe.each(statusPairs())("from %s to %s", (from, to) => {
    const current = stateWith({ status: from, reviewState: "dismissed" });

    it("sets the new status and keeps the review state", () => {
      const next = applyApplicationChange(current, { status: to }, NOW);

      expect(next).toMatchObject({ status: to, reviewState: "dismissed" });
    });

    it("moves the status change time only when the status differs", () => {
      const next = applyApplicationChange(current, { status: to }, NOW);

      expect(next.statusChangedAt).toEqual(from === to ? EARLIER : NOW);
    });
  });

  it.each(APPLIED_OR_LATER)(
    "keeps the first applied date when the status moves to %s",
    (to) => {
      const next = applyApplicationChange(
        stateWith({ status: "applied", appliedAt: ORIGINAL_APPLIED_AT }),
        { status: to === "applied" ? "interviewing" : to },
        NOW,
      );

      expect(next.appliedAt).toEqual(ORIGINAL_APPLIED_AT);
    },
  );

  it.each([null, "saved"] as const)(
    "keeps the applied date when the status is corrected back to %s",
    (to) => {
      const next = applyApplicationChange(
        stateWith({ status: "applied", appliedAt: ORIGINAL_APPLIED_AT }),
        { status: to },
        NOW,
      );

      expect(next.appliedAt).toEqual(ORIGINAL_APPLIED_AT);
    },
  );

  it("leaves the status alone when the change gives none", () => {
    const current = stateWith({ status: "interviewing" });

    expect(
      applyApplicationChange(current, { reviewState: "dismissed" }, NOW),
    ).toMatchObject({ status: "interviewing", statusChangedAt: EARLIER });
  });
});

describe("applyApplicationChange review state", () => {
  it.each([
    ["opened", "dismissed"],
    ["dismissed", "opened"],
  ] as const)("moves from %s to %s without touching the status", (from, to) => {
    const current = stateWith({
      reviewState: from,
      status: "applied",
      appliedAt: ORIGINAL_APPLIED_AT,
    });

    expect(applyApplicationChange(current, { reviewState: to }, NOW)).toEqual({
      ...current,
      reviewState: to,
    });
  });

  it("returns the same values when the change is empty", () => {
    const current = stateWith({ status: "hired", appliedAt: EARLIER });

    expect(applyApplicationChange(current, {}, NOW)).toEqual(current);
  });

  it("does not modify the record it was given", () => {
    const current = stateWith({});
    const snapshot = { ...current };

    applyApplicationChange(current, { status: "applied" }, NOW);

    expect(current).toEqual(snapshot);
  });
});
