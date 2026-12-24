import { and, asc, gt, inArray, isNull } from "drizzle-orm";
import { jobs } from "@/db/job-schema";
import type { Database } from "@/db/types";
import { isTechJobTitle } from "@/lib/domain/tech-job-title";
import {
  deleteUnreferencedJobs,
  findUnreferencedJobs,
} from "./delete-unreferenced-jobs";

export const NON_TECH_CLEANUP_BATCH_SIZE = 500;
export const NON_TECH_CLEANUP_SAMPLE_SIZE = 50;

export type NonTechCleanupResult = {
  scanned: number;
  deleted: number;
  closed: number;
  kept: number;
};

type CleanupOptions = { now: Date; batchSize: number; dryRun: boolean };

type ScannedJob = { id: string; title: string; closedAt: Date | null };

type PageResult = NonTechCleanupResult & { deletedTitles: string[] };

async function readPage(
  db: Database,
  afterId: string | null,
  batchSize: number,
): Promise<ScannedJob[]> {
  return db
    .select({ id: jobs.id, title: jobs.title, closedAt: jobs.closedAt })
    .from(jobs)
    .where(afterId ? gt(jobs.id, afterId) : undefined)
    .orderBy(asc(jobs.id))
    .limit(batchSize);
}

async function closeOpenJobs(
  db: Database,
  jobIds: string[],
  now: Date,
): Promise<number> {
  if (jobIds.length === 0) return 0;
  const closed = await db
    .update(jobs)
    .set({ closedAt: now })
    .where(and(inArray(jobs.id, jobIds), isNull(jobs.closedAt)))
    .returning({ id: jobs.id });
  return closed.length;
}

async function cleanPage(
  db: Database,
  page: ScannedJob[],
  { now, dryRun }: CleanupOptions,
): Promise<PageResult> {
  const nonTech = page.filter(({ title }) => !isTechJobTitle(title));
  const nonTechIds = nonTech.map(({ id }) => id);
  const removable = new Set(
    dryRun
      ? await findUnreferencedJobs(db, nonTechIds)
      : await deleteUnreferencedJobs(db, nonTechIds),
  );

  const deletedTitles: string[] = [];
  const openReferencedIds: string[] = [];
  let kept = 0;
  for (const job of nonTech) {
    if (removable.has(job.id)) deletedTitles.push(job.title);
    else if (job.closedAt === null) openReferencedIds.push(job.id);
    else kept += 1;
  }

  const closed = dryRun
    ? openReferencedIds.length
    : await closeOpenJobs(db, openReferencedIds, now);
  return {
    scanned: page.length,
    deleted: removable.size,
    closed,
    kept: kept + openReferencedIds.length - closed,
    deletedTitles,
  };
}

function cleanNextPage(
  db: Database,
  afterId: string | null,
  options: CleanupOptions,
) {
  return db.transaction(async (tx) => {
    const page = await readPage(tx, afterId, options.batchSize);
    return { page, cleaned: await cleanPage(tx, page, options) };
  });
}

export async function deleteNonTechJobs(
  db: Database,
  options: CleanupOptions,
): Promise<NonTechCleanupResult & { sampleTitles: string[] }> {
  const total: NonTechCleanupResult = {
    scanned: 0,
    deleted: 0,
    closed: 0,
    kept: 0,
  };
  if (!Number.isInteger(options.batchSize) || options.batchSize < 1) {
    throw new RangeError("batchSize must be a positive integer");
  }
  const sampleTitles: string[] = [];
  let afterId: string | null = null;
  let pageLength = options.batchSize;

  while (pageLength === options.batchSize) {
    const { page, cleaned } = await cleanNextPage(db, afterId, options);
    total.scanned += cleaned.scanned;
    total.deleted += cleaned.deleted;
    total.closed += cleaned.closed;
    total.kept += cleaned.kept;
    if (options.dryRun) {
      const room = NON_TECH_CLEANUP_SAMPLE_SIZE - sampleTitles.length;
      sampleTitles.push(...cleaned.deletedTitles.slice(0, room));
    }
    pageLength = page.length;
    afterId = page.at(-1)?.id ?? afterId;
  }

  return { ...total, sampleTitles };
}
