import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { digestRequest } from "@/lib/notifications/digest-request";

const NOTIFICATION_QUEUE_REGION = "eu-west-2";
const QUEUE_TIMEOUT_MS = 5000;
const QUEUE_MAX_ATTEMPTS = 3;

type QueueClient = { send(command: SendMessageCommand): Promise<unknown> };

export type NotificationQueue = {
  publishDigestRequest(matchRunId: string): Promise<void>;
};

export function createNotificationQueue({
  queueUrl,
  client,
}: {
  queueUrl: string;
  client: QueueClient;
}): NotificationQueue {
  return {
    async publishDigestRequest(matchRunId) {
      await client.send(
        new SendMessageCommand({
          QueueUrl: queueUrl,
          MessageBody: JSON.stringify(digestRequest(matchRunId)),
        }),
      );
    },
  };
}

export function createLambdaNotificationQueue(
  queueUrl: string,
): NotificationQueue {
  const client = new SQSClient({
    region: NOTIFICATION_QUEUE_REGION,
    maxAttempts: QUEUE_MAX_ATTEMPTS,
    requestHandler: { requestTimeout: QUEUE_TIMEOUT_MS },
  });
  return createNotificationQueue({ queueUrl, client });
}
