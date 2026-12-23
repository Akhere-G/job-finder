import type { Logger } from "@/lib/logging/logger";
import { summariseDailyRun } from "@/lib/workflow/summarise-daily-run";
import { loadRuntime, logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type SummariseDailyRunDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  summariseDailyRun: typeof summariseDailyRun;
  logger: Logger;
};

export function createSummariseDailyRunHandler(deps: SummariseDailyRunDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "summarise_daily_run_failed",
      async () => {
        const { db } = await deps.loadRuntime();
        return deps.summariseDailyRun({ db }, event);
      },
    );
  };
}

export const handler = createSummariseDailyRunHandler({
  loadRuntime,
  summariseDailyRun,
  logger,
});
