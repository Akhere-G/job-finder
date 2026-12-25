import { db } from "@/db/client";
import { TRACKED_JOBS_PAGE_SIZE } from "@/components/applications/application-requests";
import {
  countTrackedApplications,
  listOwnedApplications,
} from "@/lib/applications/application-queries";
import { toListedApplicationResponse } from "@/lib/applications/application-response";
import {
  trackerQuery,
  type TrackerFilter,
} from "@/lib/applications/tracker-filter";

export async function loadTrackedApplicationsPage(
  userId: string,
  filter: TrackerFilter | undefined,
) {
  const [page, counts] = await Promise.all([
    listOwnedApplications(db, userId, {
      ...trackerQuery(filter),
      limit: TRACKED_JOBS_PAGE_SIZE,
    }),
    countTrackedApplications(db, userId),
  ]);
  return {
    applications: page.applications.map(toListedApplicationResponse),
    nextCursor: page.nextCursor,
    counts,
  };
}
