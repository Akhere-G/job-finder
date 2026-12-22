import type { SavedSearch } from "@/db/saved-search-schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database } from "@/db/types";
import { listRunHistory, findRunOf } from "./run-history";
import { listRunResults, type RunResult } from "./run-results";
import { findOwnedSavedSearch } from "./saved-search-queries";

const HISTORY_PAGE_SIZE = 20;

export type HistoryRun = { run: SearchRun; isLatest: boolean };

export type SavedSearchDetail = {
  savedSearch: SavedSearch;
  resultsRun: SearchRun | null;
  results: RunResult[];
  newestRun: SearchRun | null;
  history: HistoryRun[];
};

export type RunDetail = {
  savedSearch: SavedSearch;
  run: SearchRun;
  results: RunResult[];
};

export async function loadSavedSearchDetail(
  db: Database,
  userId: string,
  searchId: string,
): Promise<SavedSearchDetail | null> {
  const found = await findOwnedSavedSearch(db, userId, searchId);
  if (!found) return null;

  const { savedSearch, latestRun: resultsRun } = found;
  const { runs } = await listRunHistory(db, savedSearch.id, {
    limit: HISTORY_PAGE_SIZE,
  });
  const newest = runs[0] ?? null;
  return {
    savedSearch,
    resultsRun,
    results: resultsRun ? await listRunResults(db, userId, resultsRun) : [],
    newestRun: newest && newest.id !== resultsRun?.id ? newest : null,
    history: runs.map((run) => ({
      run,
      isLatest: run.id === savedSearch.latestSearchRunId,
    })),
  };
}

export async function loadRunDetail(
  db: Database,
  userId: string,
  searchId: string,
  runId: string,
): Promise<RunDetail | null> {
  const found = await findOwnedSavedSearch(db, userId, searchId);
  if (!found) return null;

  const run = await findRunOf(db, found.savedSearch.id, runId);
  if (!run) return null;
  return {
    savedSearch: found.savedSearch,
    run,
    results: await listRunResults(db, userId, run),
  };
}
