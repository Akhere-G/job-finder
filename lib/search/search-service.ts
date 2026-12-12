import type { relations } from "@/db/schema";
import { toPublishedSalary } from "@/lib/ats/salary";
import { BOARD_FRESHNESS_HOURS } from "@/lib/config/parse-config";
import { toApiWorkMode } from "@/lib/domain/work-mode";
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
const PROVIDER_APPLY_HOSTS: Record<SearchJob["source"], readonly string[]> = {
  greenhouse: [
    "boards.greenhouse.io",
    "job-boards.greenhouse.io",
    "boards.eu.greenhouse.io",
    "job-boards.eu.greenhouse.io",
  ],
  lever: ["jobs.lever.co", "jobs.eu.lever.co"],
  ashby: ["jobs.ashbyhq.com"],
};

function approvedApplyUrl(job: RankedJob["job"]): string | undefined {
  const url = URL.parse(job.applyUrl);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port
  ) {
    return;
  }

  const employerWebsite = job.board?.employer?.websiteUrl;
  const employerUrl = employerWebsite ? URL.parse(employerWebsite) : null;
  const isEmployerHost =
    employerUrl?.protocol === "https:" && employerUrl.hostname === url.hostname;
  if (
    PROVIDER_APPLY_HOSTS[job.externalSource].includes(url.hostname) ||
    isEmployerHost
  ) {
    return url.href;
  }
}

function toSearchJob({ job, rank }: RankedJob): SearchJob | undefined {
  const employer = job.board?.employer;
  const applyUrl = approvedApplyUrl(job);
  if (!employer || !applyUrl) return;

  const { salaryMin, salaryMax, salaryCurrency, salaryPeriod } =
    toPublishedSalary(job);
  const salary =
    salaryMin !== null &&
    salaryMax !== null &&
    salaryCurrency !== null &&
    salaryPeriod !== null
      ? {
          min: salaryMin,
          max: salaryMax,
          currency: salaryCurrency,
          period: salaryPeriod,
        }
      : null;

  return {
    jobId: job.id,
    title: job.title,
    company: { id: employer.id, name: employer.name },
    location: job.locationText,
    workMode: toApiWorkMode(job.workMode),
    salary,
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
