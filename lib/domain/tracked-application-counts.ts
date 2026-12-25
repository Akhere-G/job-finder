import type {
  ApplicationStatus,
  ApplicationSummary,
} from "./application-transitions";

export type TrackedApplicationCounts = Record<ApplicationStatus, number> & {
  all: number;
  dismissed: number;
};

export function isTrackedApplication({ status }: ApplicationSummary): boolean {
  return status !== null;
}

export function emptyTrackedCounts(): TrackedApplicationCounts {
  return {
    all: 0,
    saved: 0,
    applied: 0,
    interviewing: 0,
    withdrew: 0,
    rejected: 0,
    hired: 0,
    dismissed: 0,
  };
}

export function addToCounts(
  counts: TrackedApplicationCounts,
  state: ApplicationSummary,
  amount: number,
) {
  if (state.reviewState === "dismissed") counts.dismissed += amount;
  if (state.status === null) return;
  counts.all += amount;
  counts[state.status] += amount;
}

export function updateTrackedCounts(
  counts: TrackedApplicationCounts,
  before: ApplicationSummary,
  after: ApplicationSummary,
): TrackedApplicationCounts {
  const next = { ...counts };
  addToCounts(next, before, -1);
  addToCounts(next, after, 1);
  return next;
}
