import { eq } from "drizzle-orm";
import { z } from "zod";
import { savedSearches } from "@/db/schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database } from "@/db/types";
import {
  createSearchRun,
  SavedSearchNotFoundError,
} from "@/lib/matching/create-search-run";
import {
  executeSearchRun,
  type ExecuteSearchRunDeps,
} from "@/lib/matching/execute-search-run";
import { idSchema, runDateSchema } from "./workflow-input";

export class SearchRunInProgressError extends Error {}

export type RunScheduledSearchResult = {
  searchRunId: string | null;
  status: SearchRun["status"] | "skipped";
  notificationEligible: boolean;
};

const inputSchema = z.object({
  savedSearchId: idSchema,
  runDate: runDateSchema,
});

const SKIPPED: RunScheduledSearchResult = {
  searchRunId: null,
  status: "skipped",
  notificationEligible: false,
};

async function readSavedSearch(db: Database, savedSearchId: string) {
  const [savedSearch] = await db
    .select({
      status: savedSearches.status,
      alertsEnabled: savedSearches.alertsEnabled,
    })
    .from(savedSearches)
    .where(eq(savedSearches.id, savedSearchId));
  if (!savedSearch) {
    throw new SavedSearchNotFoundError("Saved search not found");
  }
  return savedSearch;
}

export async function runScheduledSearch(
  deps: ExecuteSearchRunDeps,
  input: unknown,
): Promise<RunScheduledSearchResult> {
  const { savedSearchId, runDate } = inputSchema.parse(input);
  const { db, now } = deps;
  if ((await readSavedSearch(db, savedSearchId)).status !== "active") {
    return SKIPPED;
  }

  const run = await createSearchRun(
    db,
    {
      savedSearchId,
      trigger: "scheduled",
      idempotencyKey: `scheduled:${savedSearchId}:${runDate}`,
      runDate,
    },
    now(),
  );
  const { searchRunId, status } = await executeSearchRun(
    { ...deps, refreshBoards: false },
    run.id,
  );
  if (status === "pending" || status === "running") {
    throw new SearchRunInProgressError("Search run is still in progress");
  }

  const finalSearch = await readSavedSearch(db, savedSearchId);
  const notificationEligible =
    status === "complete" &&
    finalSearch.status === "active" &&
    finalSearch.alertsEnabled;
  return { searchRunId, status, notificationEligible };
}
