export const APPLICATION_STATUSES = [
  "saved",
  "applied",
  "interviewing",
  "withdrew",
  "rejected",
  "hired",
] as const;

export const REVIEW_STATES = ["opened", "dismissed"] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export type ReviewState = (typeof REVIEW_STATES)[number];

const APPLIED_OR_LATER: ReadonlySet<ApplicationStatus> = new Set([
  "applied",
  "interviewing",
  "withdrew",
  "rejected",
  "hired",
]);

export type ApplicationState = {
  status: ApplicationStatus | null;
  reviewState: ReviewState;
  appliedAt: Date | null;
  statusChangedAt: Date;
};

export type ApplicationSummary = Pick<
  ApplicationState,
  "status" | "reviewState"
>;

export type ApplicationChange = {
  status?: ApplicationStatus | null;
  reviewState?: ReviewState;
};

export function isAppliedOrLater(status: ApplicationStatus | null): boolean {
  return status !== null && APPLIED_OR_LATER.has(status);
}

function newApplicationState(now: Date): ApplicationState {
  return {
    status: null,
    reviewState: "opened",
    appliedAt: null,
    statusChangedAt: now,
  };
}

function firstAppliedAt(
  state: ApplicationState,
  status: ApplicationStatus | null,
  now: Date,
): Date | null {
  if (state.appliedAt) return state.appliedAt;
  return isAppliedOrLater(status) ? now : null;
}

function changeStatus(
  state: ApplicationState,
  status: ApplicationStatus | null,
  now: Date,
): ApplicationState {
  if (status === state.status) return state;
  return {
    ...state,
    status,
    appliedAt: firstAppliedAt(state, status, now),
    statusChangedAt: now,
  };
}

export function applyApplicationChange(
  current: ApplicationState | null,
  change: ApplicationChange,
  now: Date,
): ApplicationState {
  const state = current ?? newApplicationState(now);
  const withStatus =
    change.status === undefined
      ? state
      : changeStatus(state, change.status, now);
  return {
    ...withStatus,
    reviewState: change.reviewState ?? withStatus.reviewState,
  };
}
