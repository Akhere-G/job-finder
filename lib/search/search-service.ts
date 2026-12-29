import type { relations } from "@/db/schema";
import type { StoredProfileDetails } from "@/lib/accounts/read-profile-details";
import { publishedSalaryRange } from "@/lib/ats/salary";
import { BOARD_FRESHNESS_HOURS } from "@/lib/config/parse-config";
import {
  assessJobV3,
  type JobAssessment,
  type JobInsightsForScoring,
} from "@/lib/domain/scoring/rules-v3";
import type { EmployerFacts } from "@/lib/domain/scoring/rules-v3-types";
import { toApiWorkMode } from "@/lib/domain/work-mode";
import { approvedApplyUrl } from "@/lib/jobs/apply-url";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SearchCriteria } from "./criteria";
import { pageResults } from "./page-results";
import {
  jobDistanceMiles,
  searchOrigin,
  toSearchScoringProfile,
} from "./profile-search";
import { readJobInsights } from "./read-job-insights";
import type { SearchJob, SearchMatch, SearchResponse } from "./response";
import type { ResultView } from "./result-view";
import { searchAndRankJobs } from "./search-jobs";
import {
  readActiveBoards,
  readCatalogueSnapshot,
  summariseCoverage,
} from "./catalogue";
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
  profile?: StoredProfileDetails | null;
};
type Insights = ReadonlyMap<string, JobInsightsForScoring>;
type RankedEmployer = NonNullable<
  NonNullable<RankedJob["job"]["board"]>["employer"]
>;

const NO_INSIGHTS: Insights = new Map();

function toSearchMatch(assessment: JobAssessment): SearchMatch {
  return {
    verdict: assessment.verdict,
    badges: assessment.badges,
    reasons: assessment.reasons,
    watchOut: assessment.watchOut,
  };
}

function toSearchJob(
  { job, rank, collapsedCount }: RankedJob,
  assessment: JobAssessment | null,
  distanceMiles: number | null,
): SearchJob | undefined {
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
    match: assessment ? toSearchMatch(assessment) : null,
    distanceMiles,
  };
}

function employerFactsOf(
  employer: RankedEmployer | null,
): EmployerFacts | null {
  if (!employer) return null;
  return {
    sector: employer.sector,
    sizeBand: employer.sizeBand,
    visaSponsorListed: employer.visaSponsorListed,
  };
}

function readSearchSnapshot(
  db: Database,
  criteria: SearchCriteria,
  personalised: boolean,
  asOf: Date,
) {
  return readCatalogueSnapshot(db, async (tx) => {
    const boards = await readActiveBoards(tx);
    const ranked = await searchAndRankJobs(
      criteria,
      tx,
      activeRulesScoring(asOf),
    );
    const insights = personalised
      ? await readJobInsights(
          tx,
          ranked.map(({ job }) => job.id),
        )
      : NO_INSIGHTS;
    return { boards, ranked, insights };
  });
}

export async function runSearch(
  db: Database,
  criteria: SearchCriteria,
  view: ResultView,
  {
    now,
    freshnessHours = BOARD_FRESHNESS_HOURS,
    profile = null,
  }: SearchOptions,
): Promise<SearchResult> {
  const asOf = now();
  const { boards, ranked, insights } = await readSearchSnapshot(
    db,
    criteria,
    profile !== null,
    asOf,
  );
  const scoringProfile = profile
    ? toSearchScoringProfile(profile, criteria)
    : null;
  const origin = searchOrigin(profile, criteria);

  const candidates = [];
  let tooFarCount = 0;
  let avoidedSectorCount = 0;
  for (const item of ranked) {
    const assessment = scoringProfile
      ? assessJobV3(
          scoringProfile,
          {
            ...item.job,
            employer: employerFactsOf(item.job.board?.employer ?? null),
          },
          insights.get(item.job.id) ?? null,
          asOf,
        )
      : null;
    if (assessment?.gates.includes("unwanted_sector")) {
      avoidedSectorCount += 1;
      continue;
    }
    if (assessment?.gates.includes("beyond_distance")) {
      tooFarCount += 1;
      continue;
    }
    const distanceMiles = jobDistanceMiles(origin, item.job);
    const result = toSearchJob(item, assessment, distanceMiles);
    if (!result) continue;
    candidates.push({
      job: item.job,
      rank: { score: assessment?.score ?? item.rank.score },
      distanceMiles,
      hidden: assessment?.verdict === "might_not_be_a_fit",
      result,
    });
  }
  const paged = pageResults(candidates, view, criteria);
  const coverage = summariseCoverage(boards, { now: asOf, freshnessHours });

  return {
    data: { results: paged.results },
    meta: {
      resultCount: paged.results.length,
      totalCount: paged.totalCount,
      page: paged.page,
      pageCount: paged.pageCount,
      sort: view.sort,
      hiddenCount: paged.hiddenCount,
      tooFarCount,
      avoidedSectorCount,
      personalised: profile !== null,
      boardsChecked: coverage.boardsChecked,
      employerCount: coverage.employerCount,
      partialCoverage: coverage.partialCoverage,
      oldestCheckAt: coverage.oldestCheckAt?.toISOString() ?? null,
    },
  };
}
