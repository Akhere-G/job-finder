import { londonDate } from "@/lib/domain/london-date";
import {
  executeDailyMatch,
  type ExecuteDailyMatchDeps,
  type ExecuteDailyMatchResult,
} from "./execute-daily-match";

export async function runTodaysMatch(
  deps: ExecuteDailyMatchDeps,
  userId: string,
): Promise<ExecuteDailyMatchResult | null> {
  try {
    return await executeDailyMatch(deps, userId, londonDate(deps.now()));
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "todays_match_failed",
        errorClass: error instanceof Error ? error.name : typeof error,
      }),
    );
    return null;
  }
}
