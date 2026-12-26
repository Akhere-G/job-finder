import { createHash } from "node:crypto";
import { inArray, sql } from "drizzle-orm";
import { jobInsights } from "@/db/job-insight-schema";
import type { Database } from "@/db/types";
import {
  extractJobInsights,
  JOB_INSIGHTS_EXTRACTOR,
} from "@/lib/domain/job-insights";

const INSIGHT_WRITE_BATCH_SIZE = 200;

export type JobDescription = { jobId: string; description: string | null };

type InsightRow = typeof jobInsights.$inferInsert;

export function hashDescription(description: string): string {
  return createHash("sha256").update(description).digest("hex");
}

async function storedHashes(
  db: Database,
  jobIds: string[],
): Promise<Map<string, string>> {
  const hashes = new Map<string, string>();
  if (jobIds.length === 0) return hashes;
  const rows = await db
    .select({ jobId: jobInsights.jobId, inputHash: jobInsights.inputHash })
    .from(jobInsights)
    .where(inArray(jobInsights.jobId, jobIds));
  for (const row of rows) hashes.set(row.jobId, row.inputHash);
  return hashes;
}

function toInsightRow(
  jobId: string,
  description: string,
  inputHash: string,
  now: Date,
): InsightRow {
  return {
    jobId,
    ...extractJobInsights(description),
    inputHash,
    extractor: JOB_INSIGHTS_EXTRACTOR,
    extractedAt: now,
  };
}

function excluded(column: string) {
  return sql.raw(`excluded."${column}"`);
}

async function writeInsights(db: Database, rows: InsightRow[]): Promise<void> {
  for (let start = 0; start < rows.length; start += INSIGHT_WRITE_BATCH_SIZE) {
    await db
      .insert(jobInsights)
      .values(rows.slice(start, start + INSIGHT_WRITE_BATCH_SIZE))
      .onConflictDoUpdate({
        target: jobInsights.jobId,
        set: {
          requiredSkills: sql`${excluded("required_skills")}`,
          niceToHaveSkills: sql`${excluded("nice_to_have_skills")}`,
          requirements: sql`${excluded("requirements")}`,
          minYearsRequired: sql`${excluded("min_years_required")}`,
          seniorityHint: sql`${excluded("seniority_hint")}`,
          inputHash: sql`${excluded("input_hash")}`,
          extractor: sql`${excluded("extractor")}`,
          extractedAt: sql`${excluded("extracted_at")}`,
          responsibilities: null,
          benefits: null,
          applicationProcess: null,
          companyValues: null,
          sectionsVersion: 0,
        },
        setWhere: sql`${jobInsights.inputHash} <> ${excluded("input_hash")}`,
      });
  }
}

export async function syncJobInsights(
  db: Database,
  descriptions: JobDescription[],
  now: Date,
): Promise<number> {
  const jobIds: string[] = [];
  for (const entry of descriptions) jobIds.push(entry.jobId);
  const hashes = await storedHashes(db, jobIds);
  const rows: InsightRow[] = [];
  for (const { jobId, description } of descriptions) {
    if (description === null) continue;
    const inputHash = hashDescription(description);
    if (hashes.get(jobId) === inputHash) continue;
    rows.push(toInsightRow(jobId, description, inputHash, now));
  }
  await writeInsights(db, rows);
  return rows.length;
}
