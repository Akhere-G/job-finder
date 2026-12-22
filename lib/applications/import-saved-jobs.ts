import { inArray } from "drizzle-orm";
import { applications, jobs } from "@/db/schema";
import type { Transaction } from "@/db/types";
import { applyApplicationChange } from "@/lib/domain/application-transitions";
import { isUuid } from "@/lib/searches/saved-search-queries";

export type ImportSavedJobsResult = {
  imported: number;
  alreadySaved: number;
  ignored: number;
};

async function findKnownJobIds(
  tx: Transaction,
  candidateIds: string[],
): Promise<string[]> {
  if (candidateIds.length === 0) return [];
  const known = await tx
    .select({ id: jobs.id })
    .from(jobs)
    .where(inArray(jobs.id, candidateIds));
  return known.map(({ id }) => id);
}

async function insertSavedApplications(
  tx: Transaction,
  userId: string,
  jobIds: string[],
  now: Date,
): Promise<number> {
  if (jobIds.length === 0) return 0;
  const initial = applyApplicationChange(null, { reviewState: "saved" }, now);
  const inserted = await tx
    .insert(applications)
    .values(
      jobIds.map((jobId) => ({
        userId,
        jobId,
        ...initial,
        createdAt: now,
        updatedAt: now,
      })),
    )
    .onConflictDoNothing()
    .returning({ id: applications.id });
  return inserted.length;
}

export async function importSavedJobs(
  tx: Transaction,
  userId: string,
  requestedIds: string[],
  now: Date,
): Promise<ImportSavedJobsResult> {
  const uniqueIds = [...new Set(requestedIds)];
  const knownIds = await findKnownJobIds(tx, uniqueIds.filter(isUuid));
  const imported = await insertSavedApplications(tx, userId, knownIds, now);
  return {
    imported,
    alreadySaved: knownIds.length - imported,
    ignored: uniqueIds.length - knownIds.length,
  };
}
