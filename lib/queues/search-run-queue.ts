import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { googleWebIdentityCredentials } from "@/lib/aws/google-web-identity";
import { searchRunRequest } from "@/lib/matching/search-run-request";

export {
  fetchGoogleIdentityToken,
  GoogleIdentityTokenError,
  WEB_IDENTITY_AUDIENCE,
} from "@/lib/aws/google-web-identity";

export const SEARCH_RUN_QUEUE_REGION = "eu-west-2";

const QUEUE_TIMEOUT_MS = 5000;
const QUEUE_MAX_ATTEMPTS = 2;

type QueueClient = { send(command: SendMessageCommand): Promise<unknown> };

export type SearchRunQueue = {
  dispatchSearchRun(searchRunId: string): Promise<void>;
};

export function createSearchRunQueue({
  queueUrl,
  client,
}: {
  queueUrl: string;
  client: QueueClient;
}): SearchRunQueue {
  return {
    async dispatchSearchRun(searchRunId) {
      await client.send(
        new SendMessageCommand({
          QueueUrl: queueUrl,
          MessageBody: JSON.stringify(searchRunRequest(searchRunId)),
        }),
      );
    },
  };
}

export function createFederatedSearchRunQueue({
  queueUrl,
  roleArn,
}: {
  queueUrl: string;
  roleArn: string;
}): SearchRunQueue {
  const client = new SQSClient({
    region: SEARCH_RUN_QUEUE_REGION,
    credentials: googleWebIdentityCredentials(roleArn, SEARCH_RUN_QUEUE_REGION),
    maxAttempts: QUEUE_MAX_ATTEMPTS,
    requestHandler: { requestTimeout: QUEUE_TIMEOUT_MS },
  });
  return createSearchRunQueue({ queueUrl, client });
}
