// @vitest-environment node
import type { SendMessageCommand } from "@aws-sdk/client-sqs";
import { describe, expect, it, vi } from "vitest";
import { createNotificationQueue } from "@/lib/queues/notification-queue";

const QUEUE_URL =
  "https://sqs.eu-west-2.amazonaws.com/123456789012/buzzscout-production-notifications";
const SEARCH_RUN_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";

describe("notification queue", () => {
  it("sends only the schema version and run id", async () => {
    const send = vi.fn<(command: SendMessageCommand) => Promise<object>>(
      async () => ({}),
    );

    await createNotificationQueue({
      queueUrl: QUEUE_URL,
      client: { send },
    }).publishDigestRequest(SEARCH_RUN_ID);

    const { input } = send.mock.calls[0][0];
    expect(input.QueueUrl).toBe(QUEUE_URL);
    expect(JSON.parse(input.MessageBody ?? "")).toEqual({
      schemaVersion: 1,
      searchRunId: SEARCH_RUN_ID,
    });
  });
});
