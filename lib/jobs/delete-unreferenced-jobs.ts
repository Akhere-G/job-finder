import { and, eq, inArray, notExists } from "drizzle-orm";
import { applications } from "@/db/application-schema";
import { dailyMatches } from "@/db/daily-match-schema";
import { jobs } from "@/db/job-schema";
import { notificationJobs } from "@/db/notification-schema";
import { jobMatches } from "@/db/search-run-schema";
import type { Database } from "@/db/types";

function unreferencedAmong(db: Database, jobIds: string[]) {
  return and(
    inArray(jobs.id, jobIds),
    notExists(
      db
        .select({ jobId: applications.jobId })
        .from(applications)
        .where(eq(applications.jobId, jobs.id)),
    ),
    notExists(
      db
        .select({ jobId: jobMatches.jobId })
        .from(jobMatches)
        .where(eq(jobMatches.jobId, jobs.id)),
    ),
    notExists(
      db
        .select({ jobId: dailyMatches.jobId })
        .from(dailyMatches)
        .where(eq(dailyMatches.jobId, jobs.id)),
    ),
    notExists(
      db
        .select({ jobId: notificationJobs.jobId })
        .from(notificationJobs)
        .where(eq(notificationJobs.jobId, jobs.id)),
    ),
  );
}

export async function findUnreferencedJobs(
  db: Database,
  jobIds: string[],
): Promise<string[]> {
  if (jobIds.length === 0) return [];
  const found = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(unreferencedAmong(db, jobIds));
  return found.map(({ id }) => id);
}

export async function deleteUnreferencedJobs(
  db: Database,
  jobIds: string[],
): Promise<string[]> {
  if (jobIds.length === 0) return [];
  const deleted = await db
    .delete(jobs)
    .where(unreferencedAmong(db, jobIds))
    .returning({ id: jobs.id });
  return deleted.map(({ id }) => id);
}
