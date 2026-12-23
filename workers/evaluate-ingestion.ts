import type { Logger } from "@/lib/logging/logger";
import { evaluateIngestion } from "@/lib/workflow/evaluate-ingestion";
import { logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";

type EvaluateIngestionDeps = {
  evaluateIngestion: typeof evaluateIngestion;
  logger: Logger;
};

export function createEvaluateIngestionHandler(deps: EvaluateIngestionDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "evaluate_ingestion_failed",
      async () => deps.evaluateIngestion(event),
    );
  };
}

export const handler = createEvaluateIngestionHandler({
  evaluateIngestion,
  logger,
});
