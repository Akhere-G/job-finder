import {
  isAppliedOrLater,
  type ApplicationSummary,
} from "./application-transitions";
import { londonDate } from "./london-date";

export const DIGEST_BOARD_FRESHNESS_HOURS = 48;
const HOUR_MS = 60 * 60 * 1000;

export type DigestIneligibleReason =
  | "run_not_complete"
  | "digests_off"
  | "email_not_verified"
  | "digest_date_passed";

export type DigestApplication = ApplicationSummary;

export type DigestMatch = {
  jobId: string;
  rank: number;
  closed: boolean;
  boardLastSuccessfulFetchAt: Date | null;
  application: DigestApplication | null;
  previouslyNotified: boolean;
};

export type DigestEligibility = {
  matchRunId: string;
  run: { status: string; runDate: string };
  user: { emailDigestsEnabled: boolean; emailVerified: boolean };
};

export type DigestCandidate = DigestEligibility & { matches: DigestMatch[] };

export type DigestPlan =
  | { kind: "ineligible"; reason: DigestIneligibleReason }
  | { kind: "empty" }
  | { kind: "digest"; digestDate: string; jobIds: string[] };

export function findDigestIneligibility(
  { run, user }: DigestEligibility,
  now: Date,
): DigestIneligibleReason | null {
  if (run.status !== "complete") return "run_not_complete";
  if (!user.emailDigestsEnabled) return "digests_off";
  if (!user.emailVerified) return "email_not_verified";
  if (run.runDate < londonDate(now)) return "digest_date_passed";
  return null;
}

function hasFreshBoard(match: DigestMatch, now: Date): boolean {
  const fetchedAt = match.boardLastSuccessfulFetchAt;
  if (!fetchedAt) return false;
  const ageMs = now.getTime() - fetchedAt.getTime();
  return ageMs <= DIGEST_BOARD_FRESHNESS_HOURS * HOUR_MS;
}

function isReviewedAway(application: DigestApplication | null): boolean {
  if (!application) return false;
  return (
    application.reviewState === "dismissed" ||
    isAppliedOrLater(application.status)
  );
}

function isNewForDigest(match: DigestMatch, now: Date): boolean {
  return (
    !match.closed &&
    !match.previouslyNotified &&
    !isReviewedAway(match.application) &&
    hasFreshBoard(match, now)
  );
}

export function selectNewDigestJobIds(
  matches: DigestMatch[],
  now: Date,
): string[] {
  const kept: DigestMatch[] = [];
  for (const match of matches) {
    if (isNewForDigest(match, now)) kept.push(match);
  }
  kept.sort((first, second) => first.rank - second.rank);
  const jobIds: string[] = [];
  for (const match of kept) jobIds.push(match.jobId);
  return jobIds;
}

export function planDigest(candidate: DigestCandidate, now: Date): DigestPlan {
  const reason = findDigestIneligibility(candidate, now);
  if (reason) return { kind: "ineligible", reason };
  const jobIds = selectNewDigestJobIds(candidate.matches, now);
  if (jobIds.length === 0) return { kind: "empty" };
  return { kind: "digest", digestDate: candidate.run.runDate, jobIds };
}
