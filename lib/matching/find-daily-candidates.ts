import {
  and,
  cosineDistance,
  eq,
  isNull,
  ne,
  sql,
  type SQL,
} from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  applications,
  dailyMatches,
  employerBoards,
  jobInsights,
  jobs,
  type relations,
} from "@/db/schema";
import type {
  JobInsightsForScoring,
  ScorableJobV3,
} from "@/lib/domain/scoring/rules-v3-types";
import { EMBEDDING_MODEL_ID } from "@/lib/embeddings/embedding-model";
import { hasValidEmbedding } from "@/lib/embeddings/valid-embedding";

type Database = NodePgDatabase<typeof relations>;

export type DailyCandidate = {
  job: ScorableJobV3 & { id: string };
  insights: JobInsightsForScoring | null;
  profileSimilarity: number | null;
};

export type DailyCandidateQuery = {
  userId: string;
  runDate: string;
  profileEmbedding: number[] | null;
};

function handledByPerson(userId: string): SQL {
  return sql`EXISTS (SELECT 1 FROM ${applications} WHERE ${applications.userId} = ${userId} AND ${applications.jobId} = ${jobs.id} AND (${applications.reviewState} = 'dismissed' OR ${applications.status} <> 'not_applied'))`;
}

function matchedBefore(userId: string, runDate: string): SQL {
  return sql`EXISTS (SELECT 1 FROM ${dailyMatches} WHERE ${dailyMatches.userId} = ${userId} AND ${dailyMatches.jobId} = ${jobs.id} AND (${dailyMatches.matchedOn} <> ${runDate} OR EXISTS (SELECT 1 FROM ${applications} WHERE ${applications.userId} = ${userId} AND ${applications.jobId} = ${jobs.id})))`;
}

function similarityTo(profileEmbedding: number[] | null): SQL<number | null> {
  if (!profileEmbedding) return sql<number | null>`NULL::float8`;
  return sql<
    number | null
  >`CASE WHEN ${hasValidEmbedding(jobs, EMBEDDING_MODEL_ID)} THEN 1 - (${cosineDistance(jobs.embedding, profileEmbedding)}) END`;
}

export async function findDailyCandidates(
  db: Database,
  { userId, runDate, profileEmbedding }: DailyCandidateQuery,
): Promise<DailyCandidate[]> {
  const rows = await db
    .select({
      id: jobs.id,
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
      postedAt: jobs.postedAt,
      firstSeenAt: jobs.firstSeenAt,
      requiredSkills: jobInsights.requiredSkills,
      niceToHaveSkills: jobInsights.niceToHaveSkills,
      minYearsRequired: jobInsights.minYearsRequired,
      seniorityHint: jobInsights.seniorityHint,
      hasInsights: sql<boolean>`${jobInsights.jobId} IS NOT NULL`,
      profileSimilarity: similarityTo(profileEmbedding),
    })
    .from(jobs)
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .leftJoin(jobInsights, eq(jobInsights.jobId, jobs.id))
    .where(
      and(
        isNull(jobs.closedAt),
        eq(employerBoards.active, true),
        ne(jobs.locationScope, "non_uk"),
        sql`NOT ${handledByPerson(userId)}`,
        sql`NOT ${matchedBefore(userId, runDate)}`,
      ),
    );

  const candidates: DailyCandidate[] = [];
  for (const row of rows) {
    const {
      requiredSkills,
      niceToHaveSkills,
      minYearsRequired,
      seniorityHint,
      hasInsights,
      profileSimilarity,
      ...job
    } = row;
    candidates.push({
      job: { ...job, description: null },
      insights: hasInsights
        ? {
            requiredSkills: requiredSkills ?? [],
            niceToHaveSkills: niceToHaveSkills ?? [],
            minYearsRequired,
            seniorityHint,
          }
        : null,
      profileSimilarity,
    });
  }
  return candidates;
}
