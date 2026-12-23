// @vitest-environment node
import type { SendMessageCommand } from "@aws-sdk/client-sqs";
import { describe, expect, it, vi } from "vitest";
import {
  createSearchRunQueue,
  fetchGoogleIdentityToken,
  GoogleIdentityTokenError,
} from "@/lib/queues/search-run-queue";

const QUEUE_URL =
  "https://sqs.eu-west-2.amazonaws.com/123456789012/buzzscout-production-search-run-requests";
const SEARCH_RUN_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";
const AUDIENCE = "sts.amazonaws.com";
const TOKEN = "header.payload.signature";

describe("search run queue", () => {
  it("sends only the schema version and run id to the queue", async () => {
    const send = vi.fn<(command: SendMessageCommand) => Promise<object>>(
      async () => ({}),
    );
    const queue = createSearchRunQueue({
      queueUrl: QUEUE_URL,
      client: { send },
    });

    await queue.dispatchSearchRun(SEARCH_RUN_ID);

    expect(send).toHaveBeenCalledTimes(1);
    const { input } = send.mock.calls[0][0];
    expect(input.QueueUrl).toBe(QUEUE_URL);
    expect(JSON.parse(input.MessageBody ?? "")).toEqual({
      schemaVersion: 1,
      searchRunId: SEARCH_RUN_ID,
    });
  });

  it("rejects when the queue refuses the message", async () => {
    const queue = createSearchRunQueue({
      queueUrl: QUEUE_URL,
      client: {
        send: async () => {
          throw new Error("AccessDenied");
        },
      },
    });

    await expect(queue.dispatchSearchRun(SEARCH_RUN_ID)).rejects.toThrow();
  });
});

describe("Google identity token", () => {
  it("asks the metadata server for a token for the audience", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(TOKEN));

    await expect(fetchGoogleIdentityToken(AUDIENCE, fetchMock)).resolves.toBe(
      TOKEN,
    );

    const [input, init] = fetchMock.mock.calls[0];
    const url = new URL(String(input));
    expect(url.origin).toBe("http://metadata.google.internal");
    expect(url.searchParams.get("audience")).toBe(AUDIENCE);
    expect(new Headers(init?.headers).get("Metadata-Flavor")).toBe("Google");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("rejects without the response body when the metadata server refuses", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response("secret detail", { status: 403 }),
    );

    const failure = fetchGoogleIdentityToken(AUDIENCE, fetchMock);

    await expect(failure).rejects.toBeInstanceOf(GoogleIdentityTokenError);
    await expect(failure).rejects.not.toThrow("secret detail");
  });
});
