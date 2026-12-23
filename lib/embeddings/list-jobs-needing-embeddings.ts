import { and, asc, eq, gte, isNull, lt, ne, not, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { employerBoards, jobs, type relations } from "@/db/schema";
import { EMBEDDING_DAILY_JOB_LIMIT } from "@/lib/config/parse-config";
import { EMBEDDING_MODEL_ID } from "./embedding-model";
import { hasValidEmbedding } from "./valid-embedding";

type Database = NodePgDatabase<typeof relations>;

export type ListJobsDeps = { db: Database; now: Date };

const DAY_MS = 24 * 60 * 60 * 1000;
const NON_UK_SCOPE = "non_uk";

function startOfUtcDay(moment: Date): Date {
  return new Date(
    Date.UTC(
      moment.getUTCFullYear(),
      moment.getUTCMonth(),
      moment.getUTCDate(),
    ),
  );
}

async function countEmbeddedToday(db: Database, now: Date): Promise<number> {
  const dayStart = startOfUtcDay(now);
  const nextDayStart = new Date(dayStart.getTime() + DAY_MS);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(jobs)
    .where(
      and(gte(jobs.embeddedAt, dayStart), lt(jobs.embeddedAt, nextDayStart)),
    );
  return row.count;
}

export async function listJobsNeedingEmbeddings(
  { db, now }: ListJobsDeps,
  limit: number,
): Promise<string[]> {
  const remainingToday =
    EMBEDDING_DAILY_JOB_LIMIT - (await countEmbeddedToday(db, now));
  const effectiveLimit = Math.min(limit, remainingToday);
  if (effectiveLimit <= 0) return [];

  const rows = await db
    .select({ id: jobs.id })
    .from(jobs)
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .where(
      and(
        isNull(jobs.closedAt),
        ne(jobs.locationScope, NON_UK_SCOPE),
        eq(employerBoards.active, true),
        not(hasValidEmbedding(jobs, EMBEDDING_MODEL_ID)),
      ),
    )
    .orderBy(sql`${jobs.embeddedAt} ASC NULLS FIRST`, asc(jobs.id))
    .limit(effectiveLimit);
  return rows.map((row) => row.id);
}
