import { and, eq, inArray } from "drizzle-orm";
import { applications } from "@/db/schema";
import type { Database } from "@/db/types";
import type { ApplicationSummary } from "@/lib/domain/application-transitions";

export async function findApplicationStates(
  db: Database,
  userId: string,
  jobIds: string[],
): Promise<Record<string, ApplicationSummary>> {
  if (jobIds.length === 0) return {};

  const rows = await db
    .select({
      jobId: applications.jobId,
      status: applications.status,
      reviewState: applications.reviewState,
    })
    .from(applications)
    .where(
      and(eq(applications.userId, userId), inArray(applications.jobId, jobIds)),
    );

  const states: Record<string, ApplicationSummary> = {};
  for (const { jobId, status, reviewState } of rows) {
    states[jobId] = { status, reviewState };
  }
  return states;
}
