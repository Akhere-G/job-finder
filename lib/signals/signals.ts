import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import {
  applications,
  employerBoards,
  employers,
  jobMatches,
  jobs,
  savedSearches,
  searchRuns,
} from "@/db/schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database } from "@/db/types";
import { publishedSalaryRange } from "@/lib/ats/salary";
import { toApiWorkMode } from "@/lib/domain/work-mode";
import { approvedApplyUrl } from "@/lib/jobs/apply-url";
import { isUuid } from "@/lib/searches/saved-search-queries";
import { fitSummaryFor } from "@/lib/searches/run-results";

export type MatchKey = { searchRunId: string; jobId: string };

export type SignalMatch = MatchKey & {
  title: string;
  employerName: string;
  location: string | null;
  workMode: ReturnType<typeof toApiWorkMode>;
  salary: ReturnType<typeof publishedSalaryRange>;
  applyUrl: string | null;
  fitSummary: string;
  isNew: boolean;
};

export type SearchSignals = {
  savedSearchId: string;
  name: string;
  completedAt: Date | null;
  newestRunStatus: SearchRun["status"] | null;
  matches: SignalMatch[];
};

async function listActiveSearches(db: Database, userId: string) {
  return db
    .select({
      id: savedSearches.id,
      name: savedSearches.name,
      latestSearchRunId: savedSearches.latestSearchRunId,
      completedAt: searchRuns.completedAt,
    })
    .from(savedSearches)
    .leftJoin(searchRuns, eq(searchRuns.id, savedSearches.latestSearchRunId))
    .where(
      and(eq(savedSearches.userId, userId), eq(savedSearches.status, "active")),
    )
    .orderBy(asc(savedSearches.createdAt), asc(savedSearches.id));
}

async function newestRunStatus(
  db: Database,
  savedSearchId: string,
): Promise<SearchRun["status"] | null> {
  const [newest] = await db
    .select({ status: searchRuns.status })
    .from(searchRuns)
    .where(eq(searchRuns.savedSearchId, savedSearchId))
    .orderBy(desc(searchRuns.requestedAt), desc(searchRuns.id))
    .limit(1);
  return newest?.status ?? null;
}

async function listCurrentMatches(
  db: Database,
  userId: string,
  searchRunIds: string[],
) {
  if (searchRunIds.length === 0) return [];
  return db
    .select({
      searchRunId: jobMatches.searchRunId,
      jobId: jobs.id,
      title: jobs.title,
      employerName: employers.name,
      employerWebsiteUrl: employers.websiteUrl,
      location: jobs.locationText,
      workMode: jobs.workMode,
      salaryMin: jobs.salaryMin,
      salaryMax: jobs.salaryMax,
      salaryCurrency: jobs.salaryCurrency,
      salaryPeriod: jobs.salaryPeriod,
      applyUrl: jobs.applyUrl,
      externalSource: jobs.externalSource,
      reasons: jobMatches.reasons,
      seenAt: jobMatches.seenAt,
    })
    .from(jobMatches)
    .innerJoin(jobs, eq(jobs.id, jobMatches.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .innerJoin(employers, eq(employers.id, employerBoards.employerId))
    .leftJoin(
      applications,
      and(eq(applications.jobId, jobs.id), eq(applications.userId, userId)),
    )
    .where(
      and(
        inArray(jobMatches.searchRunId, searchRunIds),
        isNull(jobs.closedAt),
        or(
          isNull(applications.reviewState),
          sql`${applications.reviewState} <> 'dismissed'`,
        ),
      ),
    )
    .orderBy(asc(jobMatches.rank));
}

export async function loadSignals(
  db: Database,
  userId: string,
): Promise<SearchSignals[]> {
  const searches = await listActiveSearches(db, userId);
  const runIds: string[] = [];
  for (const search of searches) {
    if (search.latestSearchRunId) runIds.push(search.latestSearchRunId);
  }
  const matches = await listCurrentMatches(db, userId, runIds);

  const signals: SearchSignals[] = [];
  for (const search of searches) {
    const searchMatches: SignalMatch[] = [];
    for (const match of matches) {
      if (match.searchRunId !== search.latestSearchRunId) continue;
      searchMatches.push({
        searchRunId: match.searchRunId,
        jobId: match.jobId,
        title: match.title,
        employerName: match.employerName,
        location: match.location,
        workMode: toApiWorkMode(match.workMode),
        salary: publishedSalaryRange(match),
        applyUrl:
          approvedApplyUrl(
            match.applyUrl,
            match.externalSource,
            match.employerWebsiteUrl,
          ) ?? null,
        fitSummary: fitSummaryFor(match.reasons),
        isNew: match.seenAt === null,
      });
    }
    signals.push({
      savedSearchId: search.id,
      name: search.name,
      completedAt: search.completedAt,
      newestRunStatus: await newestRunStatus(db, search.id),
      matches: searchMatches,
    });
  }
  return signals;
}

function matchWhere({ searchRunId, jobId }: MatchKey) {
  return and(
    eq(jobMatches.searchRunId, searchRunId),
    eq(jobMatches.jobId, jobId),
  );
}

export async function markMatchSeen(
  db: Database,
  userId: string,
  key: MatchKey,
  now: Date,
): Promise<boolean> {
  if (!isUuid(key.searchRunId) || !isUuid(key.jobId)) return false;
  const [match] = await db
    .select({ seenAt: jobMatches.seenAt })
    .from(jobMatches)
    .innerJoin(searchRuns, eq(searchRuns.id, jobMatches.searchRunId))
    .innerJoin(savedSearches, eq(savedSearches.id, searchRuns.savedSearchId))
    .where(and(matchWhere(key), eq(savedSearches.userId, userId)));
  if (!match) return false;
  if (match.seenAt === null) {
    await db
      .update(jobMatches)
      .set({ seenAt: now })
      .where(and(matchWhere(key), isNull(jobMatches.seenAt)));
  }
  return true;
}
