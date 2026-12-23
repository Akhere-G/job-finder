import { eq } from "drizzle-orm";
import { savedSearches, searchRuns } from "@/db/schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database, Transaction } from "@/db/types";

type SearchRunTrigger = SearchRun["trigger"];

export type CreateSearchRunRequest = {
  savedSearchId: string;
  trigger: SearchRunTrigger;
  idempotencyKey: string;
  runDate?: string;
  profileVersion?: number;
};

export class SavedSearchNotFoundError extends Error {}
export class IdempotencyKeyConflictError extends Error {}

export async function createSearchRun(
  db: Database | Transaction,
  {
    savedSearchId,
    trigger,
    idempotencyKey,
    runDate,
    profileVersion,
  }: CreateSearchRunRequest,
  now: Date,
): Promise<SearchRun> {
  const [savedSearch] = await db
    .select({
      criteria: savedSearches.criteria,
      criteriaVersion: savedSearches.criteriaVersion,
    })
    .from(savedSearches)
    .where(eq(savedSearches.id, savedSearchId));
  if (!savedSearch) {
    throw new SavedSearchNotFoundError("Saved search not found");
  }

  await db
    .insert(searchRuns)
    .values({
      savedSearchId,
      trigger,
      idempotencyKey,
      runDate,
      profileVersion,
      criteriaVersion: savedSearch.criteriaVersion,
      criteriaSnapshot: savedSearch.criteria,
      requestedAt: now,
    })
    .onConflictDoNothing({ target: searchRuns.idempotencyKey });

  const [run] = await db
    .select()
    .from(searchRuns)
    .where(eq(searchRuns.idempotencyKey, idempotencyKey));
  if (run.savedSearchId !== savedSearchId) {
    throw new IdempotencyKeyConflictError(
      "Idempotency key belongs to another saved search",
    );
  }
  return run;
}
