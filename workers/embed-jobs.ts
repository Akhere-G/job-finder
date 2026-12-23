import type { Logger } from "@/lib/logging/logger";
import { embedJobs } from "@/lib/workflow/embedding-tasks";
import { loadRuntime, logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type EmbedJobsDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  embedJobs: typeof embedJobs;
  logger: Logger;
};

export function createEmbedJobsHandler(deps: EmbedJobsDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(deps.logger, event, "embed_jobs_failed", async () => {
      const { db, embedder, now } = await deps.loadRuntime();
      return deps.embedJobs({ db, embedder, now }, event);
    });
  };
}

export const handler = createEmbedJobsHandler({
  loadRuntime,
  embedJobs,
  logger,
});
