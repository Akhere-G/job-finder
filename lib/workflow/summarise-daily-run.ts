import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { matchRunStatusEnum } from "@/db/enums";
import { matchRuns } from "@/db/daily-match-schema";
import type { Database } from "@/db/types";
import {
  ingestionEvaluationSchema,
  type IngestionEvaluation,
} from "./evaluate-ingestion";
import { runDateSchema } from "./workflow-input";

type MatchRunStatus = (typeof matchRunStatusEnum.enumValues)[number];

export type SummariseDailyRunDeps = {
  db: Database;
};

export type DailyRunSummary = {
  runDate: string;
  matches: Record<MatchRunStatus, number>;
  ingestion?: IngestionEvaluation;
};

const inputSchema = z.object({
  runDate: runDateSchema,
  ingestion: ingestionEvaluationSchema.nullish(),
});

async function countMatchRunsByStatus(
  db: Database,
  runDate: string,
): Promise<Record<MatchRunStatus, number>> {
  const rows = await db
    .select({ status: matchRuns.status, total: count() })
    .from(matchRuns)
    .where(eq(matchRuns.runDate, runDate))
    .groupBy(matchRuns.status);

  const matches: Record<MatchRunStatus, number> = {
    pending: 0,
    running: 0,
    complete: 0,
    failed: 0,
  };
  for (const { status, total } of rows) {
    matches[status] = total;
  }
  return matches;
}

export async function summariseDailyRun(
  { db }: SummariseDailyRunDeps,
  input: unknown,
): Promise<DailyRunSummary> {
  const { runDate, ingestion } = inputSchema.parse(input);

  const summary: DailyRunSummary = {
    runDate,
    matches: await countMatchRunsByStatus(db, runDate),
  };
  if (ingestion) summary.ingestion = ingestion;
  console.info(JSON.stringify({ event: "daily_run_summary", ...summary }));
  return summary;
}
