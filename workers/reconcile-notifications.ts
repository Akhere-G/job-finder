import type { Logger } from "@/lib/logging/logger";
import { logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";

type ReconcileNotificationsDeps = {
  logger: Logger;
};

export function createReconcileNotificationsHandler(
  deps: ReconcileNotificationsDeps,
) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "reconcile_notifications_failed",
      async (contextLogger) => {
        contextLogger.info("reconcile_notifications_skipped");
        return {};
      },
    );
  };
}

export const handler = createReconcileNotificationsHandler({ logger });
