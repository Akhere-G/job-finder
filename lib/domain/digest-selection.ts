import { londonDate } from "./london-date";

export const DIGEST_BOARD_FRESHNESS_HOURS = 48;
const HOUR_MS = 60 * 60 * 1000;

export type DigestIneligibleReason =
  | "not_scheduled"
  | "run_not_complete"
  | "search_not_active"
  | "alerts_off"
  | "run_not_latest"
  | "digests_off"
  | "email_not_verified"
  | "digest_date_passed";

export type DigestApplication = {
  status: "not_applied" | "applied" | "user_withdrew" | "company_rejected";
  reviewState: "opened" | "saved" | "dismissed";
};

export type DigestMatch = {
  jobId: string;
  rank: number;
  closed: boolean;
  boardLastSuccessfulFetchAt: Date | null;
  application: DigestApplication | null;
  previouslyNotified: boolean;
};

export type DigestEligibility = {
  searchRunId: string;
  run: {
    trigger: string;
    status: string;
    runDate: string | null;
  };
  savedSearch: {
    status: string;
    alertsEnabled: boolean;
    latestSearchRunId: string | null;
  };
  user: { emailDigestsEnabled: boolean; emailVerified: boolean };
};

export type DigestCandidate = DigestEligibility & { matches: DigestMatch[] };

export type DigestPlan =
  | { kind: "ineligible"; reason: DigestIneligibleReason }
  | { kind: "empty" }
  | { kind: "digest"; digestDate: string; jobIds: string[] };

export function findDigestIneligibility(
  { searchRunId, run, savedSearch, user }: DigestEligibility,
  now: Date,
): DigestIneligibleReason | null {
  if (run.trigger !== "scheduled" || !run.runDate) return "not_scheduled";
  if (run.status !== "complete") return "run_not_complete";
  if (savedSearch.status !== "active") return "search_not_active";
  if (!savedSearch.alertsEnabled) return "alerts_off";
  if (savedSearch.latestSearchRunId !== searchRunId) return "run_not_latest";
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
    application.status !== "not_applied"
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
  const digestDate = candidate.run.runDate;
  if (reason || !digestDate) {
    return { kind: "ineligible", reason: reason ?? "not_scheduled" };
  }
  const jobIds = selectNewDigestJobIds(candidate.matches, now);
  if (jobIds.length === 0) return { kind: "empty" };
  return { kind: "digest", digestDate, jobIds };
}
