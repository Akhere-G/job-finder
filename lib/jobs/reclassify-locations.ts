import { and, asc, eq, gt } from "drizzle-orm";
import { jobs } from "@/db/job-schema";
import type { Database } from "@/db/types";
import { classifyLocation } from "@/lib/domain/classify-location";

export const RECLASSIFY_BATCH_SIZE = 500;

const UNKNOWN_SCOPE = "unknown";

export type ReclassifyResult = { scanned: number; reclassified: number };

type ReclassifyOptions = { batchSize: number };

type UnknownJob = { id: string; locationText: string | null };

function readPage(
  db: Database,
  afterId: string | null,
  batchSize: number,
): Promise<UnknownJob[]> {
  return db
    .select({ id: jobs.id, locationText: jobs.locationText })
    .from(jobs)
    .where(
      and(
        eq(jobs.locationScope, UNKNOWN_SCOPE),
        afterId ? gt(jobs.id, afterId) : undefined,
      ),
    )
    .orderBy(asc(jobs.id))
    .limit(batchSize);
}

async function reclassifyPage(
  db: Database,
  page: UnknownJob[],
): Promise<number> {
  let reclassified = 0;
  for (const job of page) {
    const { scope, places } = classifyLocation(job.locationText ?? "");
    if (scope === UNKNOWN_SCOPE) continue;
    const updated = await db
      .update(jobs)
      .set({ locationScope: scope, locationPlaces: places })
      .where(and(eq(jobs.id, job.id), eq(jobs.locationScope, UNKNOWN_SCOPE)))
      .returning({ id: jobs.id });
    reclassified += updated.length;
  }
  return reclassified;
}

export async function reclassifyLocations(
  db: Database,
  { batchSize }: ReclassifyOptions,
): Promise<ReclassifyResult> {
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new RangeError("batchSize must be a positive integer");
  }
  const total: ReclassifyResult = { scanned: 0, reclassified: 0 };
  let afterId: string | null = null;
  let pageLength = batchSize;

  while (pageLength === batchSize) {
    const page = await readPage(db, afterId, batchSize);
    total.scanned += page.length;
    total.reclassified += await reclassifyPage(db, page);
    pageLength = page.length;
    afterId = page.at(-1)?.id ?? afterId;
  }

  return total;
}
