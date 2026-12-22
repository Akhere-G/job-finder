import { and, desc, eq } from "drizzle-orm";
import {
  employerBoards,
  employers,
  jobMatches,
  jobs,
  savedSearches,
  searchRuns,
} from "@/db/schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database } from "@/db/types";
import { toApiWorkMode, type ApiWorkMode } from "@/lib/domain/work-mode";

export type SavedSearchMatch = {
  rank: number;
  jobId: string;
  title: string;
  employerName: string;
  location: string | null;
  workMode: ApiWorkMode;
  reasons: string[];
  missingInformation: string[];
};

export type SavedSearchView = {
  name: string;
  latestRun: Pick<
    SearchRun,
    "status" | "completedAt" | "partialCoverage" | "errorCode"
  > | null;
  matches: SavedSearchMatch[];
};

async function findMatches(
  db: Database,
  searchRunId: string,
): Promise<SavedSearchMatch[]> {
  const rows = await db
    .select({
      rank: jobMatches.rank,
      jobId: jobs.id,
      title: jobs.title,
      employerName: employers.name,
      location: jobs.locationText,
      workMode: jobs.workMode,
      reasons: jobMatches.reasons,
      missingInformation: jobMatches.missingInformation,
    })
    .from(jobMatches)
    .innerJoin(jobs, eq(jobs.id, jobMatches.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .innerJoin(employers, eq(employers.id, employerBoards.employerId))
    .where(eq(jobMatches.searchRunId, searchRunId))
    .orderBy(jobMatches.rank);
  return rows.map(({ workMode, ...row }) => ({
    ...row,
    workMode: toApiWorkMode(workMode),
  }));
}

export async function getOwnedSavedSearch(
  db: Database,
  userId: string,
  savedSearchId: string,
): Promise<SavedSearchView | null> {
  const [savedSearch] = await db
    .select({ id: savedSearches.id, name: savedSearches.name })
    .from(savedSearches)
    .where(
      and(
        eq(savedSearches.id, savedSearchId),
        eq(savedSearches.userId, userId),
      ),
    );
  if (!savedSearch) return null;

  const [latestRun] = await db
    .select({
      id: searchRuns.id,
      status: searchRuns.status,
      completedAt: searchRuns.completedAt,
      partialCoverage: searchRuns.partialCoverage,
      errorCode: searchRuns.errorCode,
    })
    .from(searchRuns)
    .where(eq(searchRuns.savedSearchId, savedSearch.id))
    .orderBy(desc(searchRuns.requestedAt))
    .limit(1);
  if (!latestRun)
    return { name: savedSearch.name, latestRun: null, matches: [] };

  const { id, ...run } = latestRun;
  const matches = run.status === "complete" ? await findMatches(db, id) : [];
  return { name: savedSearch.name, latestRun: run, matches };
}
