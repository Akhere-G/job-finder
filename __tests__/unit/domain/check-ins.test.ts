import { describe, expect, it } from "vitest";
import {
  checkInAnswerStatus,
  checkInCutoffs,
  isCheckInDue,
  nextCheckInDueAt,
} from "@/lib/domain/check-ins";

const NOW = new Date("2026-12-25T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function daysBefore(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_MS);
}

describe("isCheckInDue", () => {
  it("is not due during the first day after sign-up", () => {
    expect(
      isCheckInDue({ createdAt: daysBefore(0.5), checkInDueAt: null }, NOW),
    ).toBe(false);
  });

  it("is due once a full day has passed since sign-up and no date is set", () => {
    expect(
      isCheckInDue({ createdAt: daysBefore(1), checkInDueAt: null }, NOW),
    ).toBe(true);
  });

  it("follows the stored due date when one is set", () => {
    const user = { createdAt: daysBefore(30), checkInDueAt: daysBefore(-1) };
    expect(isCheckInDue(user, NOW)).toBe(false);
    expect(isCheckInDue({ ...user, checkInDueAt: NOW }, NOW)).toBe(true);
  });
});

describe("nextCheckInDueAt", () => {
  it("is seven days later", () => {
    expect(nextCheckInDueAt(NOW)).toEqual(daysBefore(-7));
  });
});

describe("checkInCutoffs", () => {
  it("asks about applied jobs after 14 days, interviews after 10 and not again within 14", () => {
    expect(checkInCutoffs(NOW)).toEqual({
      appliedBefore: daysBefore(14),
      interviewingBefore: daysBefore(10),
      lastAskedBefore: daysBefore(14),
    });
  });
});

describe("checkInAnswerStatus", () => {
  it.each([
    ["applied", "interview", "interviewing"],
    ["applied", "rejected", "rejected"],
    ["applied", "withdrew", "withdrew"],
    ["applied", "no_news", "applied"],
    ["interviewing", "hired", "hired"],
    ["interviewing", "rejected", "rejected"],
    ["interviewing", "withdrew", "withdrew"],
    ["interviewing", "still", "interviewing"],
  ] as const)("maps %s + %s to %s", (status, answer, expected) => {
    expect(checkInAnswerStatus(status, answer)).toBe(expected);
  });

  it.each([
    ["applied", "hired"],
    ["applied", "still"],
    ["interviewing", "interview"],
    ["interviewing", "no_news"],
    ["saved", "no_news"],
    [null, "rejected"],
  ] as const)("refuses %s + %s", (status, answer) => {
    expect(checkInAnswerStatus(status, answer)).toBeNull();
  });
});
