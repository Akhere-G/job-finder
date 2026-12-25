import { and, eq, inArray, isNotNull, lt, notExists, or } from "drizzle-orm";
import {
  applications,
  dailyMatches,
  jobInsights,
  jobs,
  matchRuns,
  notifications,
  savedSearches,
  searchRuns,
} from "@/db/schema";
import type { Database } from "@/db/types";

export const RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export type RetentionDeps = { db: Database; now: () => Date };

export type RetentionResult = {
  jobsCleared: number;
  searchRunsDeleted: number;
  notificationsDeleted: number;
  jobInsightsDeleted: number;
  dailyMatchesDeleted: number;
  matchRunsDeleted: number;
};

function retentionCutoff(now: Date): Date {
  return new Date(now.getTime() - RETENTION_DAYS * DAY_MS);
}

async function clearClosedJobs(db: Database, cutoff: Date): Promise<number> {
  const cleared = await db
    .update(jobs)
    .set({
      description: null,
      embedding: null,
      embeddedInputHash: null,
      embeddingModel: null,
      embeddedAt: null,
    })
    .where(
      and(
        lt(jobs.closedAt, cutoff),
        or(isNotNull(jobs.description), isNotNull(jobs.embedding)),
      ),
    )
    .returning({ id: jobs.id });
  return cleared.length;
}

async function deleteOldRuns(db: Database, cutoff: Date): Promise<number> {
  const deleted = await db
    .delete(searchRuns)
    .where(
      and(
        lt(searchRuns.requestedAt, cutoff),
        notExists(
          db
            .select({ id: savedSearches.id })
            .from(savedSearches)
            .where(eq(savedSearches.latestSearchRunId, searchRuns.id)),
        ),
      ),
    )
    .returning({ id: searchRuns.id });
  return deleted.length;
}

async function deleteOldNotifications(
  db: Database,
  cutoff: Date,
): Promise<number> {
  const deleted = await db
    .delete(notifications)
    .where(lt(notifications.createdAt, cutoff))
    .returning({ id: notifications.id });
  return deleted.length;
}

async function deleteClosedJobInsights(
  db: Database,
  cutoff: Date,
): Promise<number> {
  const deleted = await db
    .delete(jobInsights)
    .where(
      inArray(
        jobInsights.jobId,
        db.select({ id: jobs.id }).from(jobs).where(lt(jobs.closedAt, cutoff)),
      ),
    )
    .returning({ jobId: jobInsights.jobId });
  return deleted.length;
}

async function deleteUntrackedDailyMatches(
  db: Database,
  cutoff: Date,
): Promise<number> {
  const deleted = await db
    .delete(dailyMatches)
    .where(
      and(
        lt(dailyMatches.createdAt, cutoff),
        notExists(
          db
            .select({ id: applications.id })
            .from(applications)
            .where(
              and(
                eq(applications.userId, dailyMatches.userId),
                eq(applications.jobId, dailyMatches.jobId),
                isNotNull(applications.status),
              ),
            ),
        ),
      ),
    )
    .returning({ id: dailyMatches.id });
  return deleted.length;
}

async function deleteEmptyMatchRuns(
  db: Database,
  cutoff: Date,
): Promise<number> {
  const deleted = await db
    .delete(matchRuns)
    .where(
      and(
        lt(matchRuns.requestedAt, cutoff),
        notExists(
          db
            .select({ id: dailyMatches.id })
            .from(dailyMatches)
            .where(eq(dailyMatches.matchRunId, matchRuns.id)),
        ),
      ),
    )
    .returning({ id: matchRuns.id });
  return deleted.length;
}

export async function applyRetention({
  db,
  now,
}: RetentionDeps): Promise<RetentionResult> {
  const cutoff = retentionCutoff(now());
  return {
    jobsCleared: await clearClosedJobs(db, cutoff),
    searchRunsDeleted: await deleteOldRuns(db, cutoff),
    notificationsDeleted: await deleteOldNotifications(db, cutoff),
    jobInsightsDeleted: await deleteClosedJobInsights(db, cutoff),
    dailyMatchesDeleted: await deleteUntrackedDailyMatches(db, cutoff),
    matchRunsDeleted: await deleteEmptyMatchRuns(db, cutoff),
  };
}
