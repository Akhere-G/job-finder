import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { fromWebToken } from "@aws-sdk/credential-provider-web-identity";
import { searchRunRequest } from "@/lib/matching/search-run-request";

export const SEARCH_RUN_QUEUE_REGION = "eu-west-2";
export const WEB_IDENTITY_AUDIENCE = "sts.amazonaws.com";

const METADATA_IDENTITY_URL =
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity";
const METADATA_TIMEOUT_MS = 2000;
const QUEUE_TIMEOUT_MS = 5000;
const QUEUE_MAX_ATTEMPTS = 2;
const ROLE_SESSION_NAME = "buzzscout-web";

export class GoogleIdentityTokenError extends Error {}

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

export async function fetchGoogleIdentityToken(
  audience: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const url = new URL(METADATA_IDENTITY_URL);
  url.searchParams.set("audience", audience);
  const response = await fetchImpl(url, {
    headers: { "Metadata-Flavor": "Google" },
    signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new GoogleIdentityTokenError(
      `Metadata server answered ${response.status}`,
    );
  }
  return response.text();
}

function googleWebIdentityCredentials(roleArn: string) {
  return async () => {
    const webIdentityToken = await fetchGoogleIdentityToken(
      WEB_IDENTITY_AUDIENCE,
    );
    return fromWebToken({
      roleArn,
      webIdentityToken,
      roleSessionName: ROLE_SESSION_NAME,
      clientConfig: { region: SEARCH_RUN_QUEUE_REGION },
    })();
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
    credentials: googleWebIdentityCredentials(roleArn),
    maxAttempts: QUEUE_MAX_ATTEMPTS,
    requestHandler: { requestTimeout: QUEUE_TIMEOUT_MS },
  });
  return createSearchRunQueue({ queueUrl, client });
}
