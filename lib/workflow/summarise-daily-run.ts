import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { searchRunStatusEnum } from "@/db/enums";
import { searchRuns } from "@/db/search-run-schema";
import type { Database } from "@/db/types";
import {
  ingestionEvaluationSchema,
  type IngestionEvaluation,
} from "./evaluate-ingestion";
import { runDateSchema } from "./workflow-input";

type SearchRunStatus = (typeof searchRunStatusEnum.enumValues)[number];

export type SummariseDailyRunDeps = {
  db: Database;
};

export type DailyRunSummary = {
  runDate: string;
  searches: Record<SearchRunStatus, number>;
  ingestion?: IngestionEvaluation;
};

const inputSchema = z.object({
  runDate: runDateSchema,
  ingestion: ingestionEvaluationSchema.nullish(),
});

async function countScheduledRunsByStatus(
  db: Database,
  runDate: string,
): Promise<Record<SearchRunStatus, number>> {
  const rows = await db
    .select({ status: searchRuns.status, total: count() })
    .from(searchRuns)
    .where(
      and(eq(searchRuns.trigger, "scheduled"), eq(searchRuns.runDate, runDate)),
    )
    .groupBy(searchRuns.status);

  const searches: Record<SearchRunStatus, number> = {
    pending: 0,
    running: 0,
    complete: 0,
    failed: 0,
    superseded: 0,
  };
  for (const { status, total } of rows) {
    searches[status] = total;
  }
  return searches;
}

export async function summariseDailyRun(
  { db }: SummariseDailyRunDeps,
  input: unknown,
): Promise<DailyRunSummary> {
  const { runDate, ingestion } = inputSchema.parse(input);

  const summary: DailyRunSummary = {
    runDate,
    searches: await countScheduledRunsByStatus(db, runDate),
  };
  if (ingestion) summary.ingestion = ingestion;
  console.info(JSON.stringify({ event: "daily_run_summary", ...summary }));
  return summary;
}
