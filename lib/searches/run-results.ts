import { and, eq } from "drizzle-orm";
import {
  applications,
  employerBoards,
  employers,
  jobMatches,
  jobs,
} from "@/db/schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database } from "@/db/types";
import { publishedSalaryRange } from "@/lib/ats/salary";
import { approvedApplyUrl } from "@/lib/jobs/apply-url";
import { toApiWorkMode } from "@/lib/domain/work-mode";

const NO_CONFIRMED_MATCHES = "No confirmed matches for your search criteria";

export function fitSummaryFor(reasons: string[]): string {
  return reasons[0] ?? NO_CONFIRMED_MATCHES;
}

async function readResultRows(
  db: Database,
  userId: string,
  searchRunId: string,
) {
  return db
    .select({
      rank: jobMatches.rank,
      jobId: jobs.id,
      title: jobs.title,
      companyId: employers.id,
      companyName: employers.name,
      companyWebsiteUrl: employers.websiteUrl,
      location: jobs.locationText,
      workMode: jobs.workMode,
      salaryMin: jobs.salaryMin,
      salaryMax: jobs.salaryMax,
      salaryCurrency: jobs.salaryCurrency,
      salaryPeriod: jobs.salaryPeriod,
      reasons: jobMatches.reasons,
      missingInformation: jobMatches.missingInformation,
      closedAt: jobs.closedAt,
      applyUrl: jobs.applyUrl,
      externalSource: jobs.externalSource,
      lastSeenAt: jobs.lastSeenAt,
      application: {
        status: applications.status,
        reviewState: applications.reviewState,
      },
    })
    .from(jobMatches)
    .innerJoin(jobs, eq(jobs.id, jobMatches.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .innerJoin(employers, eq(employers.id, employerBoards.employerId))
    .leftJoin(
      applications,
      and(eq(applications.jobId, jobs.id), eq(applications.userId, userId)),
    )
    .where(eq(jobMatches.searchRunId, searchRunId))
    .orderBy(jobMatches.rank);
}

export type RunResult = Awaited<ReturnType<typeof listRunResults>>[number];

export async function listRunResults(
  db: Database,
  userId: string,
  run: SearchRun,
) {
  if (run.status !== "complete") return [];

  const rows = await readResultRows(db, userId, run.id);
  return rows.map((row) => ({
    rank: row.rank,
    jobId: row.jobId,
    title: row.title,
    company: { id: row.companyId, name: row.companyName },
    location: row.location,
    workMode: toApiWorkMode(row.workMode),
    salary: publishedSalaryRange(row),
    fitSummary: fitSummaryFor(row.reasons),
    reasons: row.reasons,
    missingInformation: row.missingInformation,
    jobClosed: row.closedAt !== null,
    applyUrl:
      row.closedAt === null
        ? (approvedApplyUrl(
            row.applyUrl,
            row.externalSource,
            row.companyWebsiteUrl,
          ) ?? null)
        : null,
    lastCheckedAt: row.lastSeenAt,
    application: row.application,
  }));
}
