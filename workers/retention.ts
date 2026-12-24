import type { Logger } from "@/lib/logging/logger";
import { applyRetention } from "@/lib/retention/apply-retention";
import { loadRuntime, logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type RetentionHandlerDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  applyRetention: typeof applyRetention;
  logger: Logger;
};

export function createRetentionHandler(deps: RetentionHandlerDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(deps.logger, event, "retention_failed", async () => {
      const { db, now } = await deps.loadRuntime();
      const result = await deps.applyRetention({ db, now });
      deps.logger.info("retention_applied", result);
      return result;
    });
  };
}

export const handler = createRetentionHandler({
  loadRuntime,
  applyRetention,
  logger,
});
