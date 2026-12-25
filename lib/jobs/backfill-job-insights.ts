import { asc, eq, gt } from "drizzle-orm";
import { jobs } from "@/db/job-schema";
import type { Database } from "@/db/types";
import { toJobLocationKeys } from "@/lib/domain/distance";
import { syncJobInsights } from "./sync-job-insights";

export const BACKFILL_BATCH_SIZE = 500;

export type BackfillResult = { scanned: number; extracted: number };

type BackfillOptions = { now: Date; batchSize: number };

type StoredJob = Pick<
  typeof jobs.$inferSelect,
  | "id"
  | "description"
  | "locationText"
  | "locationScope"
  | "locationPlaces"
  | "jobLocationKeys"
>;

function readPage(
  db: Database,
  afterId: string | null,
  batchSize: number,
): Promise<StoredJob[]> {
  return db
    .select({
      id: jobs.id,
      description: jobs.description,
      locationText: jobs.locationText,
      locationScope: jobs.locationScope,
      locationPlaces: jobs.locationPlaces,
      jobLocationKeys: jobs.jobLocationKeys,
    })
    .from(jobs)
    .where(afterId ? gt(jobs.id, afterId) : undefined)
    .orderBy(asc(jobs.id))
    .limit(batchSize);
}

function sameKeys(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((key, index) => key === right[index])
  );
}

async function updateLocationKeys(
  db: Database,
  page: StoredJob[],
): Promise<void> {
  for (const job of page) {
    const keys = toJobLocationKeys(
      { scope: job.locationScope, places: job.locationPlaces },
      job.locationText ?? "",
    );
    if (sameKeys(keys, job.jobLocationKeys)) continue;
    await db
      .update(jobs)
      .set({ jobLocationKeys: keys })
      .where(eq(jobs.id, job.id));
  }
}

export async function backfillJobInsights(
  db: Database,
  { now, batchSize }: BackfillOptions,
): Promise<BackfillResult> {
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new RangeError("batchSize must be a positive integer");
  }
  const total: BackfillResult = { scanned: 0, extracted: 0 };
  let afterId: string | null = null;
  let pageLength = batchSize;

  while (pageLength === batchSize) {
    const page = await readPage(db, afterId, batchSize);
    await updateLocationKeys(db, page);
    const descriptions = [];
    for (const job of page) {
      descriptions.push({ jobId: job.id, description: job.description });
    }
    total.scanned += page.length;
    total.extracted += await syncJobInsights(db, descriptions, now);
    pageLength = page.length;
    afterId = page.at(-1)?.id ?? afterId;
  }

  return total;
}
