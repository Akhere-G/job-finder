import type { relations } from "@/db/schema";
import { toDatabaseWorkMode } from "@/lib/domain/work-mode";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SearchCriteria } from "./criteria";
import { rankJob } from "./job-ranker";

const EMBEDDING_COLUMNS_EXCLUDED = {
  embedding: false,
  embeddedInputHash: false,
  embeddingModel: false,
  embeddedAt: false,
} as const;

export type SearchDatabase = Pick<NodePgDatabase<typeof relations>, "query">;

export const JOB_RESULT_SHAPE = {
  columns: EMBEDDING_COLUMNS_EXCLUDED,
  with: {
    board: {
      columns: { id: true },
      with: {
        employer: { columns: { id: true, name: true, websiteUrl: true } },
      },
    },
  },
} as const;

export function hardJobFilter(criteria: SearchCriteria) {
  const workMode = toDatabaseWorkMode(criteria.workMode);
  return {
    closedAt: { isNull: true as const },
    board: { active: true },
    locationScope: { ne: "non_uk" as const },
    ...(workMode !== "unspecified" && {
      workMode: { in: [workMode, "unspecified" as const] },
    }),
  };
}

export async function searchJobs(
  criteria: SearchCriteria,
  database?: SearchDatabase,
) {
  const db = database ?? (await import("@/db/client")).db;

  return db.query.jobs.findMany({
    ...JOB_RESULT_SHAPE,
    where: hardJobFilter(criteria),
  });
}

export async function searchAndRankJobs(
  criteria: SearchCriteria,
  database?: SearchDatabase,
) {
  const jobs = await searchJobs(criteria, database);
  const rankedJobs = jobs.map((job) => ({ job, rank: rankJob(criteria, job) }));
  rankedJobs.sort((a, b) => {
    const scoreDiff = b.rank.score - a.rank.score;
    if (scoreDiff !== 0) return scoreDiff;

    const firstSeenDiff =
      b.job.firstSeenAt.getTime() - a.job.firstSeenAt.getTime();
    return firstSeenDiff || a.job.id.localeCompare(b.job.id);
  });
  return rankedJobs;
}
