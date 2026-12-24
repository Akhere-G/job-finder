import {
  createLambdaNotificationQueue,
  type NotificationQueue,
} from "@/lib/queues/notification-queue";

const QUEUE_URL_VARIABLE = "NOTIFICATIONS_QUEUE_URL";

export function notificationQueueFromEnv(
  env: Record<string, string | undefined>,
): NotificationQueue {
  const queueUrl = env[QUEUE_URL_VARIABLE];
  if (!queueUrl) throw new Error(`${QUEUE_URL_VARIABLE} is not set.`);
  return createLambdaNotificationQueue(queueUrl);
}
