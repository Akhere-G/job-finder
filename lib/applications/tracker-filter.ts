import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "@/lib/domain/application-transitions";

const TRACKER_PATH = "/applications";

export const NOT_FOR_ME_FILTER = "dismissed";

export type TrackerFilter = ApplicationStatus | typeof NOT_FOR_ME_FILTER;

const TRACKER_FILTERS: readonly TrackerFilter[] = [
  ...APPLICATION_STATUSES,
  NOT_FOR_ME_FILTER,
];

export function parseTrackerFilter(
  value: string | string[] | undefined,
): TrackerFilter | undefined {
  return TRACKER_FILTERS.find((filter) => filter === value);
}

export function trackerHref(filter?: TrackerFilter): string {
  return filter ? `${TRACKER_PATH}?status=${filter}` : TRACKER_PATH;
}

export function trackerQuery(filter: TrackerFilter | undefined): {
  tracked?: true;
  status?: ApplicationStatus;
  reviewState?: typeof NOT_FOR_ME_FILTER;
} {
  if (filter === NOT_FOR_ME_FILTER) return { reviewState: NOT_FOR_ME_FILTER };
  return { tracked: true, status: filter };
}
