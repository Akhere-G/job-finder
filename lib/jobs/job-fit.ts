import * as z from "zod";
import { jobInsights } from "@/db/job-insight-schema";
import { jobs } from "@/db/job-schema";
import type { Database } from "@/db/types";
import { readProfileDetails } from "@/lib/accounts/read-profile-details";
import { toScoringProfile } from "@/lib/accounts/scoring-profile";
import {
  assessJobV3,
  type JobAssessment,
  type JobInsightsForScoring,
} from "@/lib/domain/scoring/rules-v3";
import { explainFitV3, type FitV3 } from "@/lib/domain/scoring/v3-fit";
import { toJobSections, type JobSections } from "@/lib/domain/job-sections";
import { eq } from "drizzle-orm";

const jobIdSchema = z.uuid();

export type JobFit = Pick<JobAssessment, "verdict" | "badges"> & FitV3;

export type JobFitDetails = {
  requirements: string[];
  sections: JobSections;
  fit: JobFit | null;
};

export const SCORING_COLUMNS = {
  title: jobs.title,
  seniority: jobs.seniority,
  locationScope: jobs.locationScope,
  locationPlaces: jobs.locationPlaces,
  locationText: jobs.locationText,
  jobLocationKeys: jobs.jobLocationKeys,
  workMode: jobs.workMode,
  salaryMin: jobs.salaryMin,
  salaryMax: jobs.salaryMax,
  salaryCurrency: jobs.salaryCurrency,
  salaryPeriod: jobs.salaryPeriod,
  description: jobs.description,
  postedAt: jobs.postedAt,
  firstSeenAt: jobs.firstSeenAt,
  requiredSkills: jobInsights.requiredSkills,
  niceToHaveSkills: jobInsights.niceToHaveSkills,
  requirements: jobInsights.requirements,
  minYearsRequired: jobInsights.minYearsRequired,
  seniorityHint: jobInsights.seniorityHint,
  responsibilities: jobInsights.responsibilities,
  benefits: jobInsights.benefits,
  applicationProcess: jobInsights.applicationProcess,
  companyValues: jobInsights.companyValues,
};

async function readScorableJob(db: Database, jobId: string) {
  const [row] = await db
    .select(SCORING_COLUMNS)
    .from(jobs)
    .leftJoin(jobInsights, eq(jobInsights.jobId, jobs.id))
    .where(eq(jobs.id, jobId));
  return row;
}

type ScorableInsightColumns = Pick<
  NonNullable<Awaited<ReturnType<typeof readScorableJob>>>,
  "requiredSkills" | "niceToHaveSkills" | "minYearsRequired" | "seniorityHint"
>;

export function insightsOf(
  row: ScorableInsightColumns,
): JobInsightsForScoring | null {
  if (row.requiredSkills === null || row.niceToHaveSkills === null) return null;
  return {
    requiredSkills: row.requiredSkills,
    niceToHaveSkills: row.niceToHaveSkills,
    minYearsRequired: row.minYearsRequired,
    seniorityHint: row.seniorityHint,
  };
}

export async function loadJobFitDetails(
  db: Database,
  { userId, jobId, now }: { userId: string | null; jobId: string; now: Date },
): Promise<JobFitDetails | null> {
  if (!jobIdSchema.safeParse(jobId).success) return null;
  const row = await readScorableJob(db, jobId);
  if (!row) return null;
  const requirements = row.requirements ?? [];
  const sections = toJobSections(row);
  const stored = userId ? await readProfileDetails(db, userId) : null;
  if (!stored) return { requirements, sections, fit: null };

  const profile = toScoringProfile(stored);
  const insights = insightsOf(row);
  const { verdict, badges } = assessJobV3(profile, row, insights, now);
  return {
    requirements,
    sections,
    fit: { verdict, badges, ...explainFitV3(profile, row, insights, now) },
  };
}
