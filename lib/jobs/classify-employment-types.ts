import { and, asc, eq, gt, ne } from "drizzle-orm";
import { jobs } from "@/db/job-schema";
import type { Database } from "@/db/types";
import {
  classifyEmploymentType,
  type EmploymentType,
} from "@/lib/domain/employment-type";

export const CLASSIFY_EMPLOYMENT_BATCH_SIZE = 500;

export type ClassifyEmploymentResult = { scanned: number; classified: number };

type ClassifyOptions = { batchSize: number };

type StoredJob = {
  id: string;
  title: string;
  description: string | null;
  salaryPeriod: string | null;
  employmentType: EmploymentType;
};

function readPage(
  db: Database,
  afterId: string | null,
  batchSize: number,
): Promise<StoredJob[]> {
  return db
    .select({
      id: jobs.id,
      title: jobs.title,
      description: jobs.description,
      salaryPeriod: jobs.salaryPeriod,
      employmentType: jobs.employmentType,
    })
    .from(jobs)
    .where(afterId ? gt(jobs.id, afterId) : undefined)
    .orderBy(asc(jobs.id))
    .limit(batchSize);
}

async function classifyPage(db: Database, page: StoredJob[]): Promise<number> {
  let classified = 0;
  for (const job of page) {
    const employmentType = classifyEmploymentType(job);
    if (employmentType === job.employmentType) continue;
    const updated = await db
      .update(jobs)
      .set({ employmentType })
      .where(and(eq(jobs.id, job.id), ne(jobs.employmentType, employmentType)))
      .returning({ id: jobs.id });
    classified += updated.length;
  }
  return classified;
}

export async function classifyEmploymentTypes(
  db: Database,
  { batchSize }: ClassifyOptions,
): Promise<ClassifyEmploymentResult> {
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new RangeError("batchSize must be a positive integer");
  }
  const total: ClassifyEmploymentResult = { scanned: 0, classified: 0 };
  let afterId: string | null = null;
  let pageLength = batchSize;

  while (pageLength === batchSize) {
    const page = await readPage(db, afterId, batchSize);
    total.scanned += page.length;
    total.classified += await classifyPage(db, page);
    pageLength = page.length;
    afterId = page.at(-1)?.id ?? afterId;
  }

  return total;
}
