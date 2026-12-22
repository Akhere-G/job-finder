// @vitest-environment node
import { inspect } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@/db/embedding-schema";
import { createBedrockEmbedder } from "@/lib/embeddings/bedrock-embedder";
import {
  EMBEDDING_MAX_CONCURRENCY,
  EMBEDDING_MAX_RETRIES,
  EMBEDDING_MODEL_ID,
  EMBEDDING_REGION,
  EMBEDDING_REQUEST_TIMEOUT_MS,
} from "@/lib/embeddings/embedding-model";
import { EmbeddingProviderError } from "@/lib/embeddings/embedding-provider-error";
import {
  accessDeniedReply,
  createFakeBedrockHttp,
  FAKE_CREDENTIALS,
  inputTextOf,
  jsonReply,
  markerFor,
  neverReplies,
  serviceUnavailableReply,
  throttledReply,
  titanReply,
  validationReply,
  type Responder,
} from "./fake-bedrock-http";

const TOTAL_ATTEMPTS = EMBEDDING_MAX_RETRIES + 1;
const RETRY_TEST_TIMEOUT_MS = 15_000;
const FIXED_NOW = new Date("2026-12-22T12:00:00.000Z");
const PROVIDER_ECHO_MARKER = "private-career-text-7f3a";
const PROVIDER_BODY_MARKER = "provider-body-detail-5e21";
const INSPECT_DEPTH = 8;

function embedderWith(responder: Responder) {
  const http = createFakeBedrockHttp(responder);
  const embedder = createBedrockEmbedder({
    requestHandler: http.requestHandler,
    credentials: FAKE_CREDENTIALS,
  });
  return { http, embedder };
}

function replyInOrder(...replies: ReturnType<typeof titanReply>[]): Responder {
  return (_request, callNumber) => replies[callNumber - 1];
}

function echoingTitan(): Responder {
  return (request) => titanReply(inputTextOf(request));
}

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected the call to reject");
}

beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Bedrock embedder", () => {
  it("sends one signed InvokeModel request per text to the Titan model in the configured region", async () => {
    const { http, embedder } = embedderWith(echoingTitan());

    await embedder.embed(["first text", "second text"]);

    expect(http.requests).toHaveLength(2);
    for (const request of http.requests) {
      expect(request.method).toBe("POST");
      expect(request.hostname).toBe(
        `bedrock-runtime.${EMBEDDING_REGION}.amazonaws.com`,
      );
      expect(decodeURIComponent(request.path)).toBe(
        `/model/${EMBEDDING_MODEL_ID}/invoke`,
      );
      expect(request.headers.authorization).toContain(
        `/${EMBEDDING_REGION}/bedrock/aws4_request`,
      );
    }
    expect(EMBEDDING_MODEL_ID).toBe("amazon.titan-embed-text-v2:0");
    expect(EMBEDDING_REGION).toBe("eu-west-2");
  });

  it("asks for normalised vectors of the stored dimension", async () => {
    const { http, embedder } = embedderWith(echoingTitan());

    await embedder.embed(["first text"]);

    expect(JSON.parse(http.requests[0].body)).toEqual({
      inputText: "first text",
      dimensions: EMBEDDING_DIMENSIONS,
      normalize: true,
    });
    expect(EMBEDDING_DIMENSIONS).toBe(1024);
  });

  it("returns the vectors in input order even when replies arrive out of order", async () => {
    const texts = ["a", "bb", "ccc", "dddd"];
    const { embedder } = embedderWith(async (request) => {
      const text = inputTextOf(request);
      const delay = (texts.length - texts.indexOf(text)) * 10;
      await new Promise((resolve) => setTimeout(resolve, delay));
      return titanReply(text);
    });

    const vectors = await embedder.embed(texts);

    expect(vectors).toHaveLength(texts.length);
    expect(vectors.map((vector) => vector[0])).toEqual(texts.map(markerFor));
    for (const vector of vectors) {
      expect(vector).toHaveLength(EMBEDDING_DIMENSIONS);
    }
  });

  it("runs several requests together but never more than the concurrency limit", async () => {
    const texts = Array.from(
      { length: EMBEDDING_MAX_CONCURRENCY * 3 },
      (_, i) => `text ${i}`,
    );
    const { http, embedder } = embedderWith(async (request) => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      return titanReply(inputTextOf(request));
    });

    await embedder.embed(texts);

    expect(http.requests).toHaveLength(texts.length);
    expect(http.peakInFlight()).toBeGreaterThan(1);
    expect(http.peakInFlight()).toBeLessThanOrEqual(EMBEDDING_MAX_CONCURRENCY);
  });

  it("returns an empty list without any request for no texts", async () => {
    const { http, embedder } = embedderWith(echoingTitan());

    await expect(embedder.embed([])).resolves.toEqual([]);
    expect(http.requests).toHaveLength(0);
  });

  it(
    "retries a throttled request and returns the later vector",
    async () => {
      const { http, embedder } = embedderWith(
        replyInOrder(throttledReply(), throttledReply(), titanReply("x")),
      );

      const vectors = await embedder.embed(["x"]);

      expect(vectors).toHaveLength(1);
      expect(vectors[0][0]).toBe(markerFor("x"));
      expect(http.requests).toHaveLength(EMBEDDING_MAX_RETRIES + 1);
    },
    RETRY_TEST_TIMEOUT_MS,
  );

  it(
    "retries a 5xx reply and returns the later vector",
    async () => {
      const { http, embedder } = embedderWith(
        replyInOrder(serviceUnavailableReply(), titanReply("x")),
      );

      const vectors = await embedder.embed(["x"]);

      expect(vectors[0][0]).toBe(markerFor("x"));
      expect(http.requests).toHaveLength(2);
    },
    RETRY_TEST_TIMEOUT_MS,
  );

  it(
    "rejects with a throttled error after the retries are used up",
    async () => {
      const { http, embedder } = embedderWith(() => throttledReply());

      const error = await rejectionOf(embedder.embed(["x"]));

      expect(error).toBeInstanceOf(EmbeddingProviderError);
      expect(error).toMatchObject({ code: "throttled" });
      expect(http.requests).toHaveLength(TOTAL_ATTEMPTS);
    },
    RETRY_TEST_TIMEOUT_MS,
  );

  it(
    "rejects with an unavailable error when the provider keeps failing with 5xx",
    async () => {
      const { http, embedder } = embedderWith(() => serviceUnavailableReply());

      const error = await rejectionOf(embedder.embed(["x"]));

      expect(error).toBeInstanceOf(EmbeddingProviderError);
      expect(error).toMatchObject({ code: "unavailable" });
      expect(http.requests).toHaveLength(TOTAL_ATTEMPTS);
    },
    RETRY_TEST_TIMEOUT_MS,
  );

  it.each([
    ["a validation error", () => validationReply("Malformed input request")],
    ["an access error", () => accessDeniedReply()],
  ])(
    "does not retry %s and rejects with a rejected error",
    async (_label, reply) => {
      const { http, embedder } = embedderWith(() => reply());

      const error = await rejectionOf(embedder.embed(["x"]));

      expect(error).toBeInstanceOf(EmbeddingProviderError);
      expect(error).toMatchObject({ code: "rejected" });
      expect(http.requests).toHaveLength(1);
    },
  );

  it("rejects with a timeout error when the provider does not answer within the timeout", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
    const { http, embedder } = embedderWith(() => neverReplies());

    const outcome = rejectionOf(embedder.embed(["x"]));
    await vi.advanceTimersByTimeAsync(EMBEDDING_REQUEST_TIMEOUT_MS);
    const error = await outcome;

    expect(EMBEDDING_REQUEST_TIMEOUT_MS).toBe(10_000);
    expect(error).toBeInstanceOf(EmbeddingProviderError);
    expect(error).toMatchObject({ code: "timeout" });
    expect(http.requests).toHaveLength(1);
  });

  it.each([
    [
      "the wrong dimension",
      { embedding: new Array<number>(EMBEDDING_DIMENSIONS - 1).fill(0.1) },
    ],
    ["a non-numeric entry", { embedding: ["a", ...new Array(1023).fill(0.1)] }],
    ["a missing embedding", { inputTextTokenCount: 3 }],
    ["an embedding that is not a list", { embedding: "0.1,0.2" }],
  ])(
    "rejects with an invalid_response error for %s and returns no partial result",
    async (_label, invalidBody) => {
      const { http, embedder } = embedderWith((request) =>
        inputTextOf(request) === "bad"
          ? jsonReply(200, invalidBody)
          : titanReply(inputTextOf(request)),
      );

      const error = await rejectionOf(embedder.embed(["good", "bad"]));

      expect(error).toBeInstanceOf(EmbeddingProviderError);
      expect(error).toMatchObject({ code: "invalid_response" });
      expect(http.requests.length).toBeLessThanOrEqual(2);
    },
  );

  it("never puts the input text in the error", async () => {
    const { embedder } = embedderWith((request) =>
      validationReply(`Invalid input: ${inputTextOf(request)}`),
    );

    const error = await rejectionOf(
      embedder.embed([`${PROVIDER_ECHO_MARKER} and more text`]),
    );

    expect(error).toBeInstanceOf(EmbeddingProviderError);
    if (!(error instanceof EmbeddingProviderError)) return;
    const visible = [error.message, error.stack, String(error.cause ?? "")];
    expect(visible.join("\n")).not.toContain(PROVIDER_ECHO_MARKER);
  });

  it.each([
    [
      "a model timeout reply",
      () =>
        jsonReply(408, { message: "Model timed out" }, "ModelTimeoutException"),
    ],
    ["a plain 408 reply", () => jsonReply(408, { message: "Request timeout" })],
  ])(
    "rejects with a timeout error for %s",
    async (_label, reply) => {
      const { embedder } = embedderWith(() => reply());

      const error = await rejectionOf(embedder.embed(["x"]));

      expect(error).toBeInstanceOf(EmbeddingProviderError);
      expect(error).toMatchObject({ code: "timeout" });
    },
    RETRY_TEST_TIMEOUT_MS,
  );

  it("rejects with a rejected error, without sending a request, when no AWS credentials can be found", async () => {
    const http = createFakeBedrockHttp(echoingTitan());
    const embedder = createBedrockEmbedder({
      requestHandler: http.requestHandler,
      credentials: async () => {
        throw Object.assign(
          new Error("Could not load credentials from any providers"),
          { name: "CredentialsProviderError" },
        );
      },
    });

    const error = await rejectionOf(embedder.embed(["x"]));

    expect(error).toBeInstanceOf(EmbeddingProviderError);
    expect(error).toMatchObject({ code: "rejected" });
    expect(http.requests).toHaveLength(0);
  });

  it(
    "rejects with an unavailable error when the connection keeps failing",
    async () => {
      const { http, embedder } = embedderWith(() => {
        throw Object.assign(new Error("read ECONNRESET"), {
          code: "ECONNRESET",
        });
      });

      const error = await rejectionOf(embedder.embed(["x"]));

      expect(error).toBeInstanceOf(EmbeddingProviderError);
      expect(error).toMatchObject({ code: "unavailable" });
      expect(http.requests).toHaveLength(TOTAL_ATTEMPTS);
    },
    RETRY_TEST_TIMEOUT_MS,
  );

  it.each([
    [
      "a validation error",
      () => validationReply(`Invalid: ${PROVIDER_BODY_MARKER}`),
      400,
      "ValidationException",
    ],
    [
      "an access error",
      () =>
        jsonReply(
          403,
          { message: PROVIDER_BODY_MARKER },
          "AccessDeniedException",
        ),
      403,
      "AccessDeniedException",
    ],
    [
      "a throttled reply",
      () =>
        jsonReply(
          429,
          { message: PROVIDER_BODY_MARKER },
          "ThrottlingException",
        ),
      429,
      "ThrottlingException",
    ],
  ])(
    "exposes only the HTTP status and error name of %s, never the input or the provider message",
    async (_label, reply, httpStatus, providerErrorName) => {
      const { embedder } = embedderWith(() => reply());

      const error = await rejectionOf(
        embedder.embed([`${PROVIDER_ECHO_MARKER} and more text`]),
      );

      expect(error).toBeInstanceOf(EmbeddingProviderError);
      expect(error).toMatchObject({ httpStatus, providerErrorName });
      const everything = inspect(error, {
        showHidden: true,
        depth: INSPECT_DEPTH,
      });
      expect(everything).not.toContain(PROVIDER_ECHO_MARKER);
      expect(everything).not.toContain(PROVIDER_BODY_MARKER);
    },
    RETRY_TEST_TIMEOUT_MS,
  );
});
