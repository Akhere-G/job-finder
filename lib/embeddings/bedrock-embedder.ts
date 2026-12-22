import {
  BedrockRuntimeClient,
  BedrockRuntimeServiceException,
  InvokeModelCommand,
  type BedrockRuntimeClientConfig,
} from "@aws-sdk/client-bedrock-runtime";
import { z } from "zod";
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MAX_CONCURRENCY,
  EMBEDDING_MAX_RETRIES,
  EMBEDDING_MODEL_ID,
  EMBEDDING_REGION,
  EMBEDDING_REQUEST_TIMEOUT_MS,
} from "./embedding-model";
import {
  EmbeddingProviderError,
  type EmbeddingProviderErrorCode,
} from "./embedding-provider-error";

const JSON_CONTENT_TYPE = "application/json";
const HTTP_REQUEST_TIMEOUT = 408;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR_MIN = 500;
const HTTP_CLIENT_ERROR_MIN = 400;
const THROTTLING_ERROR_NAME = "ThrottlingException";
const MODEL_TIMEOUT_ERROR_NAME = "ModelTimeoutException";
const MISSING_CREDENTIALS_ERROR_NAME = "CredentialsProviderError";

const titanResponseSchema = z.object({
  embedding: z.array(z.number()).length(EMBEDDING_DIMENSIONS),
});

export type Embedder = {
  embed(texts: string[]): Promise<number[][]>;
};

export type BedrockEmbedderOptions = Pick<
  BedrockRuntimeClientConfig,
  "requestHandler" | "credentials"
>;

function codeForStatus(
  status: number,
  errorName: string,
): EmbeddingProviderErrorCode {
  if (
    status === HTTP_TOO_MANY_REQUESTS ||
    errorName === THROTTLING_ERROR_NAME
  ) {
    return "throttled";
  }
  if (
    status === HTTP_REQUEST_TIMEOUT ||
    errorName === MODEL_TIMEOUT_ERROR_NAME
  ) {
    return "timeout";
  }
  if (status >= HTTP_SERVER_ERROR_MIN) return "unavailable";
  if (status >= HTTP_CLIENT_ERROR_MIN) return "rejected";
  return "unavailable";
}

function providerFailure(error: unknown): EmbeddingProviderError {
  if (error instanceof BedrockRuntimeServiceException) {
    const httpStatus = error.$metadata.httpStatusCode;
    return new EmbeddingProviderError(
      codeForStatus(httpStatus ?? 0, error.name),
      { httpStatus, providerErrorName: error.name },
    );
  }
  if (error instanceof Error && error.name === MISSING_CREDENTIALS_ERROR_NAME) {
    return new EmbeddingProviderError("rejected", {
      providerErrorName: error.name,
    });
  }
  return new EmbeddingProviderError("unavailable");
}

function parseEmbedding(body: Uint8Array): number[] {
  try {
    const parsed = titanResponseSchema.parse(
      JSON.parse(new TextDecoder().decode(body)),
    );
    return parsed.embedding;
  } catch {
    throw new EmbeddingProviderError("invalid_response");
  }
}

export function createBedrockEmbedder(
  options: BedrockEmbedderOptions = {},
): Embedder {
  const client = new BedrockRuntimeClient({
    ...options,
    region: EMBEDDING_REGION,
    maxAttempts: EMBEDDING_MAX_RETRIES + 1,
  });

  async function invoke(text: string): Promise<Uint8Array> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, EMBEDDING_REQUEST_TIMEOUT_MS);
    try {
      const output = await client.send(
        new InvokeModelCommand({
          modelId: EMBEDDING_MODEL_ID,
          contentType: JSON_CONTENT_TYPE,
          accept: JSON_CONTENT_TYPE,
          body: JSON.stringify({
            inputText: text,
            dimensions: EMBEDDING_DIMENSIONS,
            normalize: true,
          }),
        }),
        { abortSignal: controller.signal },
      );
      return output.body;
    } catch (error) {
      throw timedOut
        ? new EmbeddingProviderError("timeout")
        : providerFailure(error);
    } finally {
      clearTimeout(timer);
    }
  }

  async function embedOne(text: string): Promise<number[]> {
    return parseEmbedding(await invoke(text));
  }

  async function embed(texts: string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    let nextIndex = 0;
    let failed = false;

    async function work(): Promise<void> {
      while (!failed && nextIndex < texts.length) {
        const index = nextIndex++;
        try {
          vectors[index] = await embedOne(texts[index]);
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    }

    const workers: Promise<void>[] = [];
    const workerCount = Math.min(EMBEDDING_MAX_CONCURRENCY, texts.length);
    for (let i = 0; i < workerCount; i++) workers.push(work());
    await Promise.all(workers);
    return vectors;
  }

  return { embed };
}
