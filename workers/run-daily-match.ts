import type { Logger } from "@/lib/logging/logger";
import { runDailyMatch } from "@/lib/workflow/run-daily-match";
import { loadRuntime, logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type RunDailyMatchDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  runDailyMatch: typeof runDailyMatch;
  logger: Logger;
};

export function createRunDailyMatchHandler(deps: RunDailyMatchDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "run_daily_match_failed",
      async () => {
        const { db, matchingEmbedder, now } = await deps.loadRuntime();
        return deps.runDailyMatch(
          { db, embedder: matchingEmbedder, now },
          event,
        );
      },
    );
  };
}

export const handler = createRunDailyMatchHandler({
  loadRuntime,
  runDailyMatch,
  logger,
});
