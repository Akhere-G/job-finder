import { and, count, desc, eq, isNull, or, sql, type SQL } from "drizzle-orm";
import * as z from "zod";
import {
  applications,
  dailyMatches,
  employerBoards,
  employers,
  jobInsights,
  jobs,
} from "@/db/schema";
import type { Database } from "@/db/types";
import { publishedSalaryRange } from "@/lib/ats/salary";
import type { StoredProfileDetails } from "@/lib/accounts/read-profile-details";
import { toScoringProfile } from "@/lib/accounts/scoring-profile";
import type { ApplicationSummary } from "@/lib/domain/application-transitions";
import { assessJobV3, type JobAssessment } from "@/lib/domain/scoring/rules-v3";
import { toApiWorkMode } from "@/lib/domain/work-mode";
import { approvedApplyUrl } from "./apply-url";
import { insightsOf, SCORING_COLUMNS, withEmployerFacts } from "./job-fit";

export const MATCH_DAY_LIMIT = 14;

export const matchDaySchema = z.iso.date();

export type MatchDay = { matchedOn: string; count: number };

export type DailyJob = Pick<JobAssessment, "verdict" | "badges"> & {
  jobId: string;
  title: string;
  employerName: string;
  location: string | null;
  workMode: ReturnType<typeof toApiWorkMode>;
  salary: ReturnType<typeof publishedSalaryRange>;
  applyUrl: string | null;
  reason: string | null;
  watchOut: string | null;
  application: ApplicationSummary | null;
};

function shownTo(userId: string): SQL | undefined {
  return and(
    eq(dailyMatches.userId, userId),
    isNull(jobs.closedAt),
    or(
      isNull(applications.reviewState),
      sql`${applications.reviewState} <> 'dismissed'`,
    ),
  );
}

function withApplication(userId: string) {
  return and(
    eq(applications.jobId, dailyMatches.jobId),
    eq(applications.userId, userId),
  );
}

export async function listMatchDays(
  db: Database,
  userId: string,
): Promise<MatchDay[]> {
  return db
    .select({ matchedOn: dailyMatches.matchedOn, count: count() })
    .from(dailyMatches)
    .innerJoin(jobs, eq(jobs.id, dailyMatches.jobId))
    .leftJoin(applications, withApplication(userId))
    .where(shownTo(userId))
    .groupBy(dailyMatches.matchedOn)
    .orderBy(desc(dailyMatches.matchedOn))
    .limit(MATCH_DAY_LIMIT);
}

export async function loadMatchDay(
  db: Database,
  {
    userId,
    matchedOn,
    stored,
    now,
  }: {
    userId: string;
    matchedOn: string;
    stored: StoredProfileDetails;
    now: Date;
  },
): Promise<DailyJob[]> {
  const rows = await db
    .select({
      ...SCORING_COLUMNS,
      jobId: jobs.id,
      employerName: employers.name,
      employerWebsiteUrl: employers.websiteUrl,
      applyUrl: jobs.applyUrl,
      externalSource: jobs.externalSource,
      status: applications.status,
      reviewState: applications.reviewState,
    })
    .from(dailyMatches)
    .innerJoin(jobs, eq(jobs.id, dailyMatches.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .innerJoin(employers, eq(employers.id, employerBoards.employerId))
    .leftJoin(jobInsights, eq(jobInsights.jobId, jobs.id))
    .leftJoin(applications, withApplication(userId))
    .where(and(shownTo(userId), eq(dailyMatches.matchedOn, matchedOn)))
    .orderBy(desc(dailyMatches.score), dailyMatches.jobId);

  const profile = toScoringProfile(stored);
  const dailyJobs: DailyJob[] = [];
  for (const row of rows) {
    const assessment = assessJobV3(
      profile,
      withEmployerFacts(row),
      insightsOf(row),
      now,
    );
    dailyJobs.push({
      jobId: row.jobId,
      title: row.title,
      employerName: row.employerName,
      location: row.locationText,
      workMode: toApiWorkMode(row.workMode),
      salary: publishedSalaryRange(row),
      applyUrl:
        approvedApplyUrl(
          row.applyUrl,
          row.externalSource,
          row.employerWebsiteUrl,
        ) ?? null,
      verdict: assessment.verdict,
      badges: assessment.badges,
      reason: assessment.reasons[0] ?? null,
      watchOut: assessment.watchOut[0] ?? null,
      application: row.reviewState
        ? { status: row.status, reviewState: row.reviewState }
        : null,
    });
  }
  return dailyJobs;
}
