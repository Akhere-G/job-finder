import type { relations } from "@/db/schema";
import { loadJobDetail } from "@/lib/jobs/job-detail";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SearchCriteria } from "./criteria";
import { explainFit, type FitRow } from "./explain-fit";
import type { SearchJob } from "./response";
import { DEFAULT_RESULT_VIEW } from "./result-view";
import { runSearch, SearchDatabaseUnavailableError } from "./search-service";

const MORE_FROM_RESULTS_LIMIT = 3;

type Database = NodePgDatabase<typeof relations>;
type JobDetail = NonNullable<Awaited<ReturnType<typeof loadJobDetail>>>;

export type JobSearchContext = {
  fitSummary: string;
  rows: FitRow[];
  moreFromResults: SearchJob[];
};

export type JobDetailForSearch = {
  job: JobDetail;
  search: JobSearchContext | null;
};

async function readFitJob(db: Database, jobId: string) {
  return db.query.jobs.findFirst({
    where: { id: jobId },
    columns: {
      title: true,
      locationText: true,
      locationScope: true,
      locationPlaces: true,
      workMode: true,
      seniority: true,
      salaryMin: true,
      salaryMax: true,
      salaryCurrency: true,
      salaryPeriod: true,
      description: true,
    },
  });
}

async function moreFromResults(
  db: Database,
  criteria: SearchCriteria,
  jobId: string,
  now: () => Date,
): Promise<SearchJob[]> {
  try {
    const { data } = await runSearch(db, criteria, DEFAULT_RESULT_VIEW, {
      now,
    });
    const others: SearchJob[] = [];
    for (const result of data.results) {
      if (result.jobId === jobId) continue;
      others.push(result);
      if (others.length === MORE_FROM_RESULTS_LIMIT) break;
    }
    return others;
  } catch (error) {
    if (error instanceof SearchDatabaseUnavailableError) return [];
    throw error;
  }
}

export async function loadJobDetailForSearch(
  db: Database,
  jobId: string,
  criteria: SearchCriteria | null,
  { now }: { now: () => Date },
): Promise<JobDetailForSearch | null> {
  const job = await loadJobDetail(db, jobId);
  if (!job) return null;
  if (!criteria) return { job, search: null };

  const fitJob = await readFitJob(db, jobId);
  if (!fitJob) return { job, search: null };
  const { fitSummary, rows } = explainFit(criteria, fitJob);
  return {
    job,
    search: {
      fitSummary,
      rows,
      moreFromResults: await moreFromResults(db, criteria, jobId, now),
    },
  };
}
