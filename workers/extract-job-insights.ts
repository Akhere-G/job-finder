import type { Logger } from "@/lib/logging/logger";
import { extractJobInsightsStage } from "@/lib/workflow/extract-job-insights";
import { loadRuntime, logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type ExtractJobInsightsDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  extractJobInsightsStage: typeof extractJobInsightsStage;
  logger: Logger;
};

export function createExtractJobInsightsHandler(deps: ExtractJobInsightsDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "extract_job_insights_failed",
      async (contextLogger) => {
        const { db, insightModel, now } = await deps.loadRuntime();
        const result = await deps.extractJobInsightsStage(
          { db, now, model: insightModel },
          event,
        );
        if (result.outcome === "model_failed") {
          contextLogger.error("job_insights_model_failed", {
            errorCode: result.errorCode,
          });
        }
        contextLogger.info("job_insights_extracted", {
          extracted: result.extracted,
          invalidOutputs: result.invalidOutputs,
          outcome: result.outcome,
        });
        return result;
      },
    );
  };
}

export const handler = createExtractJobInsightsHandler({
  loadRuntime,
  extractJobInsightsStage,
  logger,
});
