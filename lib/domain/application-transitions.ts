export const APPLICATION_STATUSES = [
  "not_applied",
  "applied",
  "user_withdrew",
  "company_rejected",
] as const;

export const REVIEW_STATES = ["opened", "saved", "dismissed"] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export type ReviewState = (typeof REVIEW_STATES)[number];

export type ApplicationState = {
  status: ApplicationStatus;
  reviewState: ReviewState;
  appliedAt: Date | null;
  statusChangedAt: Date;
};

export type ApplicationSummary = Pick<
  ApplicationState,
  "status" | "reviewState"
>;

export type ApplicationChange = {
  status?: ApplicationStatus;
  reviewState?: ReviewState;
};

function newApplicationState(now: Date): ApplicationState {
  return {
    status: "not_applied",
    reviewState: "opened",
    appliedAt: null,
    statusChangedAt: now,
  };
}

function changeStatus(
  state: ApplicationState,
  status: ApplicationStatus,
  now: Date,
): ApplicationState {
  if (status === state.status) return state;
  return {
    ...state,
    status,
    appliedAt: status === "applied" ? now : state.appliedAt,
    statusChangedAt: now,
  };
}

export function applyApplicationChange(
  current: ApplicationState | null,
  change: ApplicationChange,
  now: Date,
): ApplicationState {
  const state = current ?? newApplicationState(now);
  const withStatus = change.status
    ? changeStatus(state, change.status, now)
    : state;
  return {
    ...withStatus,
    reviewState: change.reviewState ?? withStatus.reviewState,
  };
}
