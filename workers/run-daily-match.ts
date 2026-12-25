import { errorName } from "@/lib/auth/log";
import type { Logger } from "@/lib/logging/logger";
import type { NotificationQueue } from "@/lib/queues/notification-queue";
import { runDailyMatch } from "@/lib/workflow/run-daily-match";
import { loadRuntime, logger } from "./runtime";
import { notificationQueueFromEnv } from "./runtime/notification-queue";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type RunDailyMatchDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  runDailyMatch: typeof runDailyMatch;
  loadQueue: () => NotificationQueue;
  logger: Logger;
};

async function publishWithoutFailing(
  queue: NotificationQueue,
  matchRunId: string,
  contextLogger: Logger,
): Promise<void> {
  try {
    await queue.publishDigestRequest(matchRunId);
  } catch (error) {
    contextLogger.error("digest_request_publish_failed", {
      matchRunId,
      errorClass: errorName(error),
    });
  }
}

export function createRunDailyMatchHandler(deps: RunDailyMatchDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "run_daily_match_failed",
      async (contextLogger) => {
        const { db, matchingEmbedder, now } = await deps.loadRuntime();
        const outcome = await deps.runDailyMatch(
          { db, embedder: matchingEmbedder, now },
          event,
        );
        if (outcome.status === "complete" && outcome.notificationEligible) {
          await publishWithoutFailing(
            deps.loadQueue(),
            outcome.matchRunId,
            contextLogger,
          );
        }
        return outcome;
      },
    );
  };
}

export const handler = createRunDailyMatchHandler({
  loadRuntime,
  runDailyMatch,
  loadQueue: () => notificationQueueFromEnv(process.env),
  logger,
});
