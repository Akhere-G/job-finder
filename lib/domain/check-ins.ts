import type { ApplicationStatus } from "./application-transitions";

export const CHECK_IN_APPLIED_AFTER_DAYS = 14;
export const CHECK_IN_INTERVIEWING_AFTER_DAYS = 10;
export const CHECK_IN_REASK_AFTER_DAYS = 14;
export const CHECK_IN_INTERVAL_DAYS = 7;
export const CHECK_IN_FIRST_AFTER_SIGN_UP_DAYS = 1;
export const MAX_CHECK_IN_JOBS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export const CHECK_IN_ANSWERS = [
  "interview",
  "hired",
  "rejected",
  "withdrew",
  "no_news",
  "still",
] as const;

export type CheckInAnswer = (typeof CHECK_IN_ANSWERS)[number];

export type CheckInStatus = Extract<
  ApplicationStatus,
  "applied" | "interviewing"
>;

const ANSWER_STATUSES: Record<
  CheckInStatus,
  Partial<Record<CheckInAnswer, ApplicationStatus>>
> = {
  applied: {
    interview: "interviewing",
    rejected: "rejected",
    withdrew: "withdrew",
    no_news: "applied",
  },
  interviewing: {
    hired: "hired",
    rejected: "rejected",
    withdrew: "withdrew",
    still: "interviewing",
  },
};

export type CheckInUser = {
  createdAt: Date;
  checkInDueAt: Date | null;
};

export type CheckInCutoffs = {
  appliedBefore: Date;
  interviewingBefore: Date;
  lastAskedBefore: Date;
};

function daysBefore(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

function daysAfter(instant: Date, days: number): Date {
  return new Date(instant.getTime() + days * DAY_MS);
}

export function isCheckInDue(user: CheckInUser, now: Date): boolean {
  const dueAt =
    user.checkInDueAt ??
    daysAfter(user.createdAt, CHECK_IN_FIRST_AFTER_SIGN_UP_DAYS);
  return now.getTime() >= dueAt.getTime();
}

export function nextCheckInDueAt(now: Date): Date {
  return daysAfter(now, CHECK_IN_INTERVAL_DAYS);
}

export function checkInCutoffs(now: Date): CheckInCutoffs {
  return {
    appliedBefore: daysBefore(now, CHECK_IN_APPLIED_AFTER_DAYS),
    interviewingBefore: daysBefore(now, CHECK_IN_INTERVIEWING_AFTER_DAYS),
    lastAskedBefore: daysBefore(now, CHECK_IN_REASK_AFTER_DAYS),
  };
}

export function isCheckInStatus(
  status: ApplicationStatus | null,
): status is CheckInStatus {
  return status === "applied" || status === "interviewing";
}

export function checkInAnswerStatus(
  status: ApplicationStatus | null,
  answer: CheckInAnswer,
): ApplicationStatus | null {
  if (!isCheckInStatus(status)) return null;
  return ANSWER_STATUSES[status][answer] ?? null;
}
