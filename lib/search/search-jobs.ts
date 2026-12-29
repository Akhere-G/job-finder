import type { relations } from "@/db/schema";
import { collapseDuplicatePostings } from "@/lib/domain/duplicate-postings";
import { toDatabaseWorkMode } from "@/lib/domain/work-mode";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SearchCriteria } from "./criteria";
import { activeRulesScoring, scoreJob, type RulesScoring } from "./score-job";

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
        employer: {
          columns: {
            id: true,
            name: true,
            websiteUrl: true,
            sector: true,
            sizeBand: true,
            visaSponsorListed: true,
          },
        },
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

const UNKNOWN_EMPLOYER = "unknown-employer:";

type CatalogueJob = {
  id: string;
  title: string;
  locationText: string | null;
  firstSeenAt: Date;
  board: { employer: { id: string } | null } | null;
};

export function collapseCatalogueDuplicates<Item>(
  items: readonly Item[],
  jobOf: (item: Item) => CatalogueJob,
) {
  const postings = [];
  for (const item of items) {
    const job = jobOf(item);
    postings.push({
      id: job.id,
      employerId: job.board?.employer?.id ?? `${UNKNOWN_EMPLOYER}${job.id}`,
      title: job.title,
      locationText: job.locationText,
      firstSeenAt: job.firstSeenAt,
      item,
    });
  }

  const collapsed = [];
  for (const { job, collapsedCount } of collapseDuplicatePostings(postings)) {
    collapsed.push({ item: job.item, collapsedCount });
  }
  return collapsed;
}

export async function searchAndRankJobs(
  criteria: SearchCriteria,
  database?: SearchDatabase,
  { version, now }: RulesScoring = activeRulesScoring(),
) {
  const jobs = await searchJobs(criteria, database);
  const rankedJobs = collapseCatalogueDuplicates(jobs, (job) => job).map(
    ({ item: job, collapsedCount }) => ({
      job,
      rank: scoreJob(criteria, job, version, now),
      collapsedCount,
    }),
  );
  rankedJobs.sort((a, b) => {
    const scoreDiff = b.rank.score - a.rank.score;
    if (scoreDiff !== 0) return scoreDiff;

    const firstSeenDiff =
      b.job.firstSeenAt.getTime() - a.job.firstSeenAt.getTime();
    return firstSeenDiff || a.job.id.localeCompare(b.job.id);
  });
  return rankedJobs;
}
