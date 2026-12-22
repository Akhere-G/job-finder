import { and, desc, eq, sql } from "drizzle-orm";
import * as z from "zod";
import { savedSearches, searchRuns } from "@/db/schema";
import type { SavedSearch } from "@/db/saved-search-schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database } from "@/db/types";

export type SavedSearchWithLatestRun = {
  savedSearch: SavedSearch;
  latestRun: SearchRun | null;
};

const STATUS_ORDER = sql`CASE ${savedSearches.status} WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END`;

export function isUuid(value: string): boolean {
  return z.guid().safeParse(value).success;
}

function selectWithLatestRun(db: Database) {
  return db
    .select({ savedSearch: savedSearches, latestRun: searchRuns })
    .from(savedSearches)
    .leftJoin(searchRuns, eq(searchRuns.id, savedSearches.latestSearchRunId));
}

export async function listOwnedSavedSearches(
  db: Database,
  userId: string,
): Promise<SavedSearchWithLatestRun[]> {
  return selectWithLatestRun(db)
    .where(eq(savedSearches.userId, userId))
    .orderBy(STATUS_ORDER, desc(savedSearches.createdAt));
}

export async function findOwnedSavedSearch(
  db: Database,
  userId: string,
  searchId: string,
): Promise<SavedSearchWithLatestRun | undefined> {
  if (!isUuid(searchId)) return;
  const [found] = await selectWithLatestRun(db).where(
    and(eq(savedSearches.id, searchId), eq(savedSearches.userId, userId)),
  );
  return found;
}

export async function deleteOwnedSavedSearch(
  db: Database,
  userId: string,
  searchId: string,
): Promise<boolean> {
  if (!isUuid(searchId)) return false;
  const deleted = await db
    .delete(savedSearches)
    .where(
      and(eq(savedSearches.id, searchId), eq(savedSearches.userId, userId)),
    )
    .returning({ id: savedSearches.id });
  return deleted.length > 0;
}
