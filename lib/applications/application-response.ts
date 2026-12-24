import type { Application } from "@/db/application-schema";
import type { ListedApplication } from "./application-queries";

export function toApplicationResponse(
  application: Application,
  closedAt: Date | null,
) {
  return {
    jobId: application.jobId,
    status: application.status,
    reviewState: application.reviewState,
    appliedAt: application.appliedAt?.toISOString() ?? null,
    statusChangedAt: application.statusChangedAt.toISOString(),
    createdAt: application.createdAt.toISOString(),
    updatedAt: application.updatedAt.toISOString(),
    jobClosed: closedAt !== null,
  };
}

export function toListedApplicationResponse({
  application,
  closedAt,
  title,
  company,
  location,
  salary,
  applyUrl,
  lastCheckedAt,
}: ListedApplication) {
  return {
    ...toApplicationResponse(application, closedAt),
    title,
    company,
    location,
    salary,
    applyUrl,
    lastCheckedAt: lastCheckedAt.toISOString(),
  };
}
