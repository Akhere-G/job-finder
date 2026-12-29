import * as z from "zod";
import { jobInsights } from "@/db/job-insight-schema";
import { employerBoards, employers } from "@/db/employer-schema";
import { jobs } from "@/db/job-schema";
import type { Database } from "@/db/types";
import { readProfileDetails } from "@/lib/accounts/read-profile-details";
import { toScoringProfile } from "@/lib/accounts/scoring-profile";
import {
  assessJobV3,
  type JobAssessment,
  type JobInsightsForScoring,
} from "@/lib/domain/scoring/rules-v3";
import type { EmployerFacts } from "@/lib/domain/scoring/rules-v3-types";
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
  employmentType: jobs.employmentType,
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
  employerSector: employers.sector,
  employerSizeBand: employers.sizeBand,
  employerVisaSponsorListed: employers.visaSponsorListed,
};

type EmployerColumns = {
  employerSector: EmployerFacts["sector"];
  employerSizeBand: EmployerFacts["sizeBand"];
  employerVisaSponsorListed: EmployerFacts["visaSponsorListed"];
};

export function withEmployerFacts<Row extends EmployerColumns>(
  row: Row,
): Row & { employer: EmployerFacts } {
  return {
    ...row,
    employer: {
      sector: row.employerSector,
      sizeBand: row.employerSizeBand,
      visaSponsorListed: row.employerVisaSponsorListed,
    },
  };
}

async function readScorableJob(db: Database, jobId: string) {
  const [row] = await db
    .select(SCORING_COLUMNS)
    .from(jobs)
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .innerJoin(employers, eq(employers.id, employerBoards.employerId))
    .leftJoin(jobInsights, eq(jobInsights.jobId, jobs.id))
    .where(eq(jobs.id, jobId));
  return row;
}

type ScorableInsightColumns = Pick<
  NonNullable<Awaited<ReturnType<typeof readScorableJob>>>,
  | "requiredSkills"
  | "niceToHaveSkills"
  | "minYearsRequired"
  | "seniorityHint"
  | "companyValues"
  | "benefits"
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
    companyValues: row.companyValues ?? [],
    benefits: row.benefits ?? [],
  };
}

export async function loadJobFitDetails(
  db: Database,
  { userId, jobId, now }: { userId: string | null; jobId: string; now: Date },
): Promise<JobFitDetails | null> {
  if (!jobIdSchema.safeParse(jobId).success) return null;
  const found = await readScorableJob(db, jobId);
  if (!found) return null;
  const row = withEmployerFacts(found);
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
