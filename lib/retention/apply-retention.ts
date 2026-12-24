import { and, eq, isNotNull, lt, notExists, or } from "drizzle-orm";
import { jobs, notifications, savedSearches, searchRuns } from "@/db/schema";
import type { Database } from "@/db/types";

export const RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export type RetentionDeps = { db: Database; now: () => Date };

export type RetentionResult = {
  jobsCleared: number;
  searchRunsDeleted: number;
  notificationsDeleted: number;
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

export async function applyRetention({
  db,
  now,
}: RetentionDeps): Promise<RetentionResult> {
  const cutoff = retentionCutoff(now());
  return {
    jobsCleared: await clearClosedJobs(db, cutoff),
    searchRunsDeleted: await deleteOldRuns(db, cutoff),
    notificationsDeleted: await deleteOldNotifications(db, cutoff),
  };
}
