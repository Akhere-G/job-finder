import type {
  ApplicationStatus,
  ApplicationSummary,
} from "./application-transitions";

export type TrackedApplicationCounts = Record<ApplicationStatus, number> & {
  all: number;
};

export function isTrackedApplication({
  status,
  reviewState,
}: ApplicationSummary) {
  return reviewState === "saved" || status !== "not_applied";
}

function addToCounts(
  counts: TrackedApplicationCounts,
  state: ApplicationSummary,
  amount: number,
) {
  if (!isTrackedApplication(state)) return;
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
