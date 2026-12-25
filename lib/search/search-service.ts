import type { relations } from "@/db/schema";
import { publishedSalaryRange } from "@/lib/ats/salary";
import {
  BOARD_FRESHNESS_HOURS,
  SEARCH_MAX_PAGES,
} from "@/lib/config/parse-config";
import { toApiWorkMode } from "@/lib/domain/work-mode";
import { approvedApplyUrl } from "@/lib/jobs/apply-url";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SearchCriteria } from "./criteria";
import type { SearchJob, SearchResponse } from "./response";
import { SEARCH_PAGE_SIZE, type ResultView } from "./result-view";
import type { searchAndRankJobs } from "./search-jobs";
import { sortRankedJobs } from "./sort-results";
import { readCatalogue, summariseCoverage } from "./catalogue";
import { activeRulesScoring } from "./score-job";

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

function toSearchJob({
  job,
  rank,
  collapsedCount,
}: RankedJob): SearchJob | undefined {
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
    collapsedCount,
  };
}

export async function runSearch(
  db: Database,
  criteria: SearchCriteria,
  view: ResultView,
  { now, freshnessHours = BOARD_FRESHNESS_HOURS }: SearchOptions,
): Promise<SearchResult> {
  const asOf = now();
  const { boards, ranked } = await readCatalogue(
    db,
    criteria,
    activeRulesScoring(asOf),
  );

  const displayable: (RankedJob & { result: SearchJob })[] = [];
  for (const item of ranked) {
    const result = toSearchJob(item);
    if (result) displayable.push({ ...item, result });
  }
  const sorted = sortRankedJobs(displayable, view.sort, criteria);
  const results = sorted
    .slice(0, view.page * SEARCH_PAGE_SIZE)
    .map(({ result }) => result);
  const coverage = summariseCoverage(boards, { now: asOf, freshnessHours });

  return {
    data: { results },
    meta: {
      resultCount: results.length,
      totalCount: sorted.length,
      page: view.page,
      sort: view.sort,
      hasMore: results.length < sorted.length && view.page < SEARCH_MAX_PAGES,
      boardsChecked: coverage.boardsChecked,
      employerCount: coverage.employerCount,
      partialCoverage: coverage.partialCoverage,
      oldestCheckAt: coverage.oldestCheckAt?.toISOString() ?? null,
    },
  };
}
