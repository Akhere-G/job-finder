import { describe, expect, it } from "vitest";
import {
  planDigest,
  type DigestCandidate,
  type DigestMatch,
} from "@/lib/domain/digest-selection";

const NOW = new Date("2026-12-23T06:00:00.000Z");
const TODAY = "2026-12-23";
const YESTERDAY = "2026-12-22";
const RUN_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";
const OTHER_RUN_ID = "1c7f2d2f-5e7b-4054-8b6f-1f2c3d4e5f62";
const FRESH_FETCH = new Date("2026-12-23T05:10:00.000Z");
const STALE_FETCH = new Date("2026-12-21T05:00:00.000Z");

function match(jobId: string, overrides: Partial<DigestMatch> = {}) {
  return {
    jobId,
    rank: 1,
    closed: false,
    boardLastSuccessfulFetchAt: FRESH_FETCH,
    application: null,
    previouslyNotified: false,
    ...overrides,
  };
}

function candidate(overrides: Partial<DigestCandidate> = {}): DigestCandidate {
  return {
    searchRunId: RUN_ID,
    run: { trigger: "scheduled", status: "complete", runDate: TODAY },
    savedSearch: {
      status: "active",
      alertsEnabled: true,
      latestSearchRunId: RUN_ID,
    },
    user: { emailDigestsEnabled: true, emailVerified: true },
    matches: [match("job-a")],
    ...overrides,
  };
}

describe("planDigest", () => {
  it.each([
    [
      "not_scheduled",
      { run: { trigger: "on_demand", status: "complete", runDate: null } },
    ],
    [
      "run_not_complete",
      { run: { trigger: "scheduled", status: "superseded", runDate: TODAY } },
    ],
    [
      "search_not_active",
      {
        savedSearch: {
          status: "paused",
          alertsEnabled: true,
          latestSearchRunId: RUN_ID,
        },
      },
    ],
    [
      "alerts_off",
      {
        savedSearch: {
          status: "active",
          alertsEnabled: false,
          latestSearchRunId: RUN_ID,
        },
      },
    ],
    [
      "run_not_latest",
      {
        savedSearch: {
          status: "active",
          alertsEnabled: true,
          latestSearchRunId: OTHER_RUN_ID,
        },
      },
    ],
    [
      "digests_off",
      { user: { emailDigestsEnabled: false, emailVerified: true } },
    ],
    [
      "email_not_verified",
      { user: { emailDigestsEnabled: true, emailVerified: false } },
    ],
    [
      "digest_date_passed",
      { run: { trigger: "scheduled", status: "complete", runDate: YESTERDAY } },
    ],
  ] as const)("is ineligible with %s", (reason, overrides) => {
    expect(planDigest(candidate(overrides), NOW)).toEqual({
      kind: "ineligible",
      reason,
    });
  });

  it("keeps only new, open, fresh and unreviewed jobs, in rank order", () => {
    const plan = planDigest(
      candidate({
        matches: [
          match("job-c", { rank: 3 }),
          match("closed", { rank: 2, closed: true }),
          match("stale-board", {
            rank: 4,
            boardLastSuccessfulFetchAt: STALE_FETCH,
          }),
          match("never-fetched", { rank: 5, boardLastSuccessfulFetchAt: null }),
          match("dismissed", {
            rank: 6,
            application: { status: "not_applied", reviewState: "dismissed" },
          }),
          match("applied", {
            rank: 7,
            application: { status: "applied", reviewState: "opened" },
          }),
          match("rejected", {
            rank: 8,
            application: { status: "company_rejected", reviewState: "saved" },
          }),
          match("notified", { rank: 9, previouslyNotified: true }),
          match("saved", {
            rank: 10,
            application: { status: "not_applied", reviewState: "saved" },
          }),
          match("job-a", { rank: 1 }),
        ],
      }),
      NOW,
    );

    expect(plan).toEqual({
      kind: "digest",
      digestDate: TODAY,
      jobIds: ["job-a", "job-c", "saved"],
    });
  });

  it("plans nothing when no new jobs remain", () => {
    const plan = planDigest(
      candidate({ matches: [match("job-a", { previouslyNotified: true })] }),
      NOW,
    );

    expect(plan).toEqual({ kind: "empty" });
  });
});
