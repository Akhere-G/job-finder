import type { Logger } from "@/lib/logging/logger";
import type { NotificationQueue } from "@/lib/queues/notification-queue";
import { reconcileNotifications } from "@/lib/workflow/reconcile-notifications";
import { loadRuntime, logger } from "./runtime";
import { notificationQueueFromEnv } from "./runtime/notification-queue";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type ReconcileNotificationsHandlerDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  loadQueue: () => NotificationQueue;
  reconcileNotifications: typeof reconcileNotifications;
  logger: Logger;
};

export function createReconcileNotificationsHandler(
  deps: ReconcileNotificationsHandlerDeps,
) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "reconcile_notifications_failed",
      async (contextLogger) => {
        const { db } = await deps.loadRuntime();
        const queue = deps.loadQueue();
        const result = await deps.reconcileNotifications(
          {
            db,
            publishDigestRequest: (searchRunId) =>
              queue.publishDigestRequest(searchRunId),
          },
          event,
        );
        contextLogger.info("notifications_reconciled", result);
        return result;
      },
    );
  };
}

export const handler = createReconcileNotificationsHandler({
  loadRuntime,
  loadQueue: () => notificationQueueFromEnv(process.env),
  reconcileNotifications,
  logger,
});
