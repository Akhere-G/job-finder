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

type SearchDatabase = Pick<NodePgDatabase<typeof relations>, "query">;

export async function searchJobs(
  criteria: SearchCriteria,
  database?: SearchDatabase,
) {
  const db = database ?? (await import("@/db/client")).db;
  const workMode = toDatabaseWorkMode(criteria.workMode);

  return db.query.jobs.findMany({
    columns: EMBEDDING_COLUMNS_EXCLUDED,
    where: {
      closedAt: { isNull: true },
      board: { active: true },
      locationScope: { ne: "non_uk" },
      ...(workMode !== "unspecified" && {
        workMode: { in: [workMode, "unspecified"] },
      }),
    },
    with: {
      board: {
        columns: { id: true },
        with: {
          employer: { columns: { id: true, name: true, websiteUrl: true } },
        },
      },
    },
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
