import type { Logger } from "@/lib/logging/logger";
import { prepareDailyRun } from "@/lib/workflow/prepare-daily-run";
import { loadRuntime, logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type PrepareDailyRunDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  prepareDailyRun: typeof prepareDailyRun;
  logger: Logger;
};

export function createPrepareDailyRunHandler(deps: PrepareDailyRunDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "prepare_daily_run_failed",
      async () => {
        const { db, now } = await deps.loadRuntime();
        return deps.prepareDailyRun({ db, now }, event);
      },
    );
  };
}

export const handler = createPrepareDailyRunHandler({
  loadRuntime,
  prepareDailyRun,
  logger,
});
