import { db } from "@/db/client";
import { TRACKED_JOBS_PAGE_SIZE } from "@/components/applications/application-requests";
import {
  countTrackedApplications,
  listOwnedApplications,
} from "@/lib/applications/application-queries";
import { toListedApplicationResponse } from "@/lib/applications/application-response";
import type { ApplicationStatus } from "@/lib/domain/application-transitions";

export async function loadTrackedApplicationsPage(
  userId: string,
  status: ApplicationStatus | undefined,
) {
  const [page, counts] = await Promise.all([
    listOwnedApplications(db, userId, {
      tracked: true,
      status,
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
