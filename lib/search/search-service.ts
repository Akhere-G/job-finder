import type { relations } from "@/db/schema";
import { publishedSalaryRange } from "@/lib/ats/salary";
import { BOARD_FRESHNESS_HOURS } from "@/lib/config/parse-config";
import { toApiWorkMode } from "@/lib/domain/work-mode";
import { approvedApplyUrl } from "@/lib/jobs/apply-url";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SearchCriteria } from "./criteria";
import type { SearchJob, SearchResponse } from "./response";
import type { searchAndRankJobs } from "./search-jobs";
import { readCatalogue, summariseCoverage } from "./catalogue";

export { SearchDatabaseUnavailableError } from "./catalogue";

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

export async function runSearch(
  db: Database,
  criteria: SearchCriteria,
  { now, freshnessHours = BOARD_FRESHNESS_HOURS }: SearchOptions,
): Promise<SearchResult> {
  const asOf = now();
  const { boards, ranked } = await readCatalogue(db, criteria);

  const results: SearchJob[] = [];
  for (const job of ranked) {
    const result = toSearchJob(job);
    if (result) results.push(result);
    if (results.length === criteria.limit) break;
  }

  const coverage = summariseCoverage(boards, { now: asOf, freshnessHours });

  return {
    data: { results },
    meta: {
      resultCount: results.length,
      boardsChecked: coverage.boardsChecked,
      employerCount: coverage.employerCount,
      partialCoverage: coverage.partialCoverage,
      oldestCheckAt: coverage.oldestCheckAt?.toISOString() ?? null,
    },
  };
}
