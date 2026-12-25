import { z } from "zod";
import {
  executeDailyMatch,
  type ExecuteDailyMatchDeps,
  type ExecuteDailyMatchResult,
} from "@/lib/matching/execute-daily-match";
import { idSchema, runDateSchema } from "./workflow-input";

export class DailyMatchInProgressError extends Error {}
export class DailyMatchFailedError extends Error {}

const inputSchema = z.object({
  userId: idSchema,
  runDate: runDateSchema,
});

export async function runDailyMatch(
  deps: ExecuteDailyMatchDeps,
  input: unknown,
): Promise<ExecuteDailyMatchResult> {
  const { userId, runDate } = inputSchema.parse(input);
  const result = await executeDailyMatch(deps, userId, runDate);
  if (result.status === "pending" || result.status === "running") {
    throw new DailyMatchInProgressError("Daily match is still in progress");
  }
  if (result.status === "failed") {
    throw new DailyMatchFailedError("Daily match failed");
  }
  return result;
}
