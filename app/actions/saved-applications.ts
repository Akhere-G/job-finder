import { db } from "@/db/client";
import { listOwnedApplications } from "@/lib/applications/application-queries";
import { toListedApplicationResponse } from "@/lib/applications/application-response";
import { getUser } from "@/lib/auth/session";
import { SAVED_JOBS_PAGE_SIZE } from "@/components/applications/application-requests";

export async function loadSavedApplicationsAction() {
  const user = await getUser();
  if (!user) return null;

  const page = await listOwnedApplications(db, user.id, {
    reviewState: "saved",
    limit: SAVED_JOBS_PAGE_SIZE,
  });
  return {
    applications: page.applications.map(toListedApplicationResponse),
    nextCursor: page.nextCursor,
  };
}
