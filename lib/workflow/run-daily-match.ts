import { eq } from "drizzle-orm";
import { z } from "zod";
import { users } from "@/db/schema";
import {
  executeDailyMatch,
  type ExecuteDailyMatchDeps,
  type ExecuteDailyMatchResult,
} from "@/lib/matching/execute-daily-match";
import { idSchema, runDateSchema } from "./workflow-input";

export class DailyMatchInProgressError extends Error {}
export class DailyMatchFailedError extends Error {}

export type RunDailyMatchResult = ExecuteDailyMatchResult & {
  notificationEligible: boolean;
};

const inputSchema = z.object({
  userId: idSchema,
  runDate: runDateSchema,
});

async function wantsDigests(
  db: ExecuteDailyMatchDeps["db"],
  userId: string,
): Promise<boolean> {
  const [user] = await db
    .select({
      emailDigestsEnabled: users.emailDigestsEnabled,
      emailVerified: users.emailVerified,
    })
    .from(users)
    .where(eq(users.id, userId));
  return Boolean(user?.emailDigestsEnabled && user.emailVerified);
}

export async function runDailyMatch(
  deps: ExecuteDailyMatchDeps,
  input: unknown,
): Promise<RunDailyMatchResult> {
  const { userId, runDate } = inputSchema.parse(input);
  const result = await executeDailyMatch(deps, userId, runDate);
  if (result.status === "pending" || result.status === "running") {
    throw new DailyMatchInProgressError("Daily match is still in progress");
  }
  if (result.status === "failed") {
    throw new DailyMatchFailedError("Daily match failed");
  }
  if (result.status !== "complete") {
    return { ...result, notificationEligible: false };
  }
  return {
    ...result,
    notificationEligible: await wantsDigests(deps.db, userId),
  };
}
