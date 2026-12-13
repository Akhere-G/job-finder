import type { relations } from "@/db/schema";
import { publishedSalaryRange } from "@/lib/ats/salary";
import { BOARD_FRESHNESS_HOURS } from "@/lib/config/parse-config";
import { toApiWorkMode } from "@/lib/domain/work-mode";
import { approvedApplyUrl } from "@/lib/jobs/apply-url";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SearchCriteria } from "./criteria";
import type { SearchJob, SearchResponse } from "./response";
import { searchAndRankJobs } from "./search-jobs";

type Database = NodePgDatabase<typeof relations>;
type RankedJob = Awaited<ReturnType<typeof searchAndRankJobs>>[number];
type SearchResult = {
  data: SearchResponse["data"];
  meta: Omit<SearchResponse["meta"], "requestId">;
};
type SearchOptions = {
  now: () => Date;
  freshnessHours?: number;
};

export class SearchDatabaseUnavailableError extends Error {}

const HOUR_MS = 60 * 60 * 1000;

function toSearchJob({ job, rank }: RankedJob): SearchJob | undefined {
  const employer = job.board?.employer;
  if (!employer) return;
  const applyUrl = approvedApplyUrl(
    job.applyUrl,
    job.externalSource,
    employer.websiteUrl,
  );
  if (!applyUrl) return;

  return {
    jobId: job.id,
    title: job.title,
    company: { id: employer.id, name: employer.name },
    location: job.locationText,
    workMode: toApiWorkMode(job.workMode),
    salary: publishedSalaryRange(job),
    fitSummary: rank.fitSummary,
    reasons: rank.reasons,
    missingInformation: rank.missingInformation,
    applyUrl,
    source: job.externalSource,
    postedAt: job.postedAt?.toISOString() ?? null,
    firstSeenAt: job.firstSeenAt.toISOString(),
    lastCheckedAt: job.lastSeenAt.toISOString(),
  };
}

async function readCatalogue(db: Database, criteria: SearchCriteria) {
  try {
    return await db.transaction(
      async (tx) => {
        const boards = await tx.query.employerBoards.findMany({
          columns: { lastSuccessfulFetchAt: true },
          where: { active: true },
        });
        const ranked = await searchAndRankJobs(criteria, tx);
        return { boards, ranked };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  } catch (cause) {
    throw new SearchDatabaseUnavailableError(
      "Search database operation failed",
      {
        cause,
      },
    );
  }
}

export async function runSearch(
  db: Database,
  criteria: SearchCriteria,
  { now, freshnessHours = BOARD_FRESHNESS_HOURS }: SearchOptions,
): Promise<SearchResult> {
  const staleBefore = now().getTime() - freshnessHours * HOUR_MS;
  const { boards, ranked } = await readCatalogue(db, criteria);
  const checks = boards.flatMap(({ lastSuccessfulFetchAt }) =>
    lastSuccessfulFetchAt ? [lastSuccessfulFetchAt.getTime()] : [],
  );

  const results: SearchJob[] = [];
  for (const job of ranked) {
    const result = toSearchJob(job);
    if (result) results.push(result);
    if (results.length === criteria.limit) break;
  }

  return {
    data: { results },
    meta: {
      resultCount: results.length,
      boardsChecked: boards.length,
      partialCoverage:
        checks.length < boards.length ||
        checks.some((check) => check <= staleBefore),
      oldestCheckAt: checks.length
        ? new Date(Math.min(...checks)).toISOString()
        : null,
    },
  };
}
