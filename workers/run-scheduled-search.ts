import { errorName } from "@/lib/auth/log";
import type { Logger } from "@/lib/logging/logger";
import type { NotificationQueue } from "@/lib/queues/notification-queue";
import { runScheduledSearch } from "@/lib/workflow/run-scheduled-search";
import { loadRuntime, logger } from "./runtime";
import { notificationQueueFromEnv } from "./runtime/notification-queue";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type RunScheduledSearchDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  runScheduledSearch: typeof runScheduledSearch;
  loadQueue: () => NotificationQueue;
  logger: Logger;
};

async function publishWithoutFailing(
  queue: NotificationQueue,
  searchRunId: string,
  contextLogger: Logger,
): Promise<void> {
  try {
    await queue.publishDigestRequest(searchRunId);
  } catch (error) {
    contextLogger.error("digest_request_publish_failed", {
      searchRunId,
      errorClass: errorName(error),
    });
  }
}

export function createRunScheduledSearchHandler(deps: RunScheduledSearchDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "run_scheduled_search_failed",
      async (contextLogger) => {
        const { db, matchingEmbedder, now } = await deps.loadRuntime();
        const outcome = await deps.runScheduledSearch(
          { db, embedder: matchingEmbedder, now },
          event,
        );
        if (outcome.notificationEligible && outcome.searchRunId) {
          await publishWithoutFailing(
            deps.loadQueue(),
            outcome.searchRunId,
            contextLogger,
          );
        }
        return outcome;
      },
    );
  };
}

export const handler = createRunScheduledSearchHandler({
  loadRuntime,
  runScheduledSearch,
  loadQueue: () => notificationQueueFromEnv(process.env),
  logger,
});
