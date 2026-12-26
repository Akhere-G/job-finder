import {
  and,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  lt,
  ne,
  notInArray,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { employerBoards } from "@/db/employer-schema";
import { jobInsights } from "@/db/job-insight-schema";
import { jobs } from "@/db/job-schema";
import type { Database } from "@/db/types";
import {
  JOB_INSIGHT_BATCH_SIZE,
  JOB_INSIGHT_DAILY_LIMIT,
} from "@/lib/config/parse-config";
import { JOB_SECTIONS_VERSION } from "@/lib/domain/job-insight-limits";
import type { NormalisedModelInsights } from "@/lib/domain/normalise-model-insights";
import type { InsightModelClient } from "@/lib/insights/bedrock-insight-client";
import { extractModelInsights } from "@/lib/insights/extract-model-insights";
import { InsightModelError } from "@/lib/insights/insight-model-error";

export const MODEL_EXTRACTOR = "nova-micro";
const NON_UK_SCOPE = "non_uk";
const DAY_MS = 24 * 60 * 60 * 1000;
export const INSIGHT_STAGE_TIME_BUDGET_MS = 12 * 60 * 1000;

const inputSchema = z.looseObject({});

export type ExtractJobInsightsDeps = {
  db: Database;
  now: () => Date;
  model: InsightModelClient | undefined;
  dailyLimit?: number;
  timeBudgetMs?: number;
};

export type InsightStageOutcome =
  "complete" | "rules_only" | "limit_reached" | "time_budget" | "model_failed";

export type ExtractJobInsightsResult = {
  extracted: number;
  invalidOutputs: number;
  outcome: InsightStageOutcome;
  errorCode?: string;
};

type Candidate = { jobId: string; description: string; inputHash: string };

function startOfUtcDay(moment: Date): Date {
  return new Date(
    Date.UTC(
      moment.getUTCFullYear(),
      moment.getUTCMonth(),
      moment.getUTCDate(),
    ),
  );
}

export async function countModelExtractionsToday(
  db: Database,
  now: Date,
): Promise<number> {
  const dayStart = startOfUtcDay(now);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(jobInsights)
    .where(
      and(
        eq(jobInsights.extractor, MODEL_EXTRACTOR),
        gte(jobInsights.extractedAt, dayStart),
        lt(jobInsights.extractedAt, new Date(dayStart.getTime() + DAY_MS)),
      ),
    );
  return row.count;
}

function pendingInsight(attempted: string[]) {
  return and(
    lt(jobInsights.sectionsVersion, JOB_SECTIONS_VERSION),
    isNull(jobs.closedAt),
    ne(jobs.locationScope, NON_UK_SCOPE),
    eq(employerBoards.active, true),
    isNotNull(jobs.description),
    sql`${jobInsights.inputHash} = encode(sha256(convert_to(${jobs.description}, 'UTF8')), 'hex')`,
    attempted.length > 0 ? notInArray(jobInsights.jobId, attempted) : undefined,
  );
}

export async function countPendingInsights(db: Database): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(jobInsights)
    .innerJoin(jobs, eq(jobs.id, jobInsights.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .where(pendingInsight([]));
  return row.count;
}

async function nextCandidates(
  db: Database,
  attempted: string[],
  limit: number,
): Promise<Candidate[]> {
  const rows = await db
    .select({
      jobId: jobInsights.jobId,
      description: jobs.description,
      inputHash: jobInsights.inputHash,
    })
    .from(jobInsights)
    .innerJoin(jobs, eq(jobs.id, jobInsights.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .where(pendingInsight(attempted))
    .orderBy(desc(jobInsights.extractedAt), jobInsights.jobId)
    .limit(limit);
  const candidates: Candidate[] = [];
  for (const row of rows) {
    if (row.description !== null) {
      candidates.push({ ...row, description: row.description });
    }
  }
  return candidates;
}

async function storeModelInsights(
  db: Database,
  candidate: Candidate,
  insights: NormalisedModelInsights,
  now: Date,
): Promise<number> {
  const stored = await db
    .update(jobInsights)
    .set({
      ...insights,
      extractor: MODEL_EXTRACTOR,
      extractedAt: now,
      sectionsVersion: JOB_SECTIONS_VERSION,
    })
    .where(
      and(
        eq(jobInsights.jobId, candidate.jobId),
        eq(jobInsights.inputHash, candidate.inputHash),
        lt(jobInsights.sectionsVersion, JOB_SECTIONS_VERSION),
      ),
    )
    .returning({ jobId: jobInsights.jobId });
  return stored.length;
}

export async function extractJobInsightsStage(
  deps: ExtractJobInsightsDeps,
  input: unknown,
): Promise<ExtractJobInsightsResult> {
  inputSchema.parse(input);
  const result: ExtractJobInsightsResult = {
    extracted: 0,
    invalidOutputs: 0,
    outcome: "complete",
  };
  if (!deps.model) return { ...result, outcome: "rules_only" };

  const startedAt = deps.now().getTime();
  const budget = deps.timeBudgetMs ?? INSIGHT_STAGE_TIME_BUDGET_MS;
  let remaining =
    (deps.dailyLimit ?? JOB_INSIGHT_DAILY_LIMIT) -
    (await countModelExtractionsToday(deps.db, deps.now()));
  const attempted: string[] = [];

  while (true) {
    if (remaining <= 0) return { ...result, outcome: "limit_reached" };
    if (deps.now().getTime() - startedAt >= budget) {
      return { ...result, outcome: "time_budget" };
    }
    const batch = await nextCandidates(
      deps.db,
      attempted,
      Math.min(JOB_INSIGHT_BATCH_SIZE, remaining),
    );
    if (batch.length === 0) return result;
    for (const candidate of batch) {
      attempted.push(candidate.jobId);
      remaining -= 1;
      try {
        const insights = await extractModelInsights(
          deps.model,
          candidate.description,
        );
        result.extracted += await storeModelInsights(
          deps.db,
          candidate,
          insights,
          deps.now(),
        );
      } catch (error) {
        if (!(error instanceof InsightModelError)) throw error;
        if (error.code !== "invalid_output") {
          return { ...result, outcome: "model_failed", errorCode: error.code };
        }
        result.invalidOutputs += 1;
      }
    }
  }
}
