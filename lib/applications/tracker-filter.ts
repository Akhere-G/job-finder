import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "@/lib/domain/application-transitions";

const TRACKER_PATH = "/applications";

export function parseTrackerStatus(
  value: string | string[] | undefined,
): ApplicationStatus | undefined {
  return APPLICATION_STATUSES.find((status) => status === value);
}

export function trackerHref(status?: ApplicationStatus): string {
  return status ? `${TRACKER_PATH}?status=${status}` : TRACKER_PATH;
}
