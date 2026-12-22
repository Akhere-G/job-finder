import { EMBEDDING_DIMENSIONS } from "@/db/embedding-schema";

export type RecordedRequest = {
  method: string;
  hostname: string;
  path: string;
  headers: Record<string, string>;
  body: string;
};

type FakeRequest = {
  method: string;
  hostname: string;
  path: string;
  headers: Record<string, string>;
  body?: unknown;
};

type HandleOptions = { abortSignal?: AbortSignal };

export type FakeReply = {
  statusCode: number;
  headers: Record<string, string>;
  body: Uint8Array;
};

export type Responder = (
  request: RecordedRequest,
  callNumber: number,
) => FakeReply | Promise<FakeReply>;

export const FAKE_CREDENTIALS = {
  accessKeyId: "AKIAFAKEFAKEFAKEFAKE",
  secretAccessKey: "fake-secret-access-key-for-tests-only",
};

const JSON_HEADERS = { "content-type": "application/json" };

export function jsonReply(
  statusCode: number,
  body: unknown,
  errorType?: string,
): FakeReply {
  const headers: Record<string, string> = { ...JSON_HEADERS };
  if (errorType) headers["x-amzn-errortype"] = errorType;
  return {
    statusCode,
    headers,
    body: new TextEncoder().encode(JSON.stringify(body)),
  };
}

export function markerFor(text: string): number {
  return text.length;
}

export function titanReply(
  inputText: string,
  dimensions = EMBEDDING_DIMENSIONS,
) {
  return jsonReply(200, {
    embedding: new Array<number>(dimensions).fill(markerFor(inputText)),
    inputTextTokenCount: 1,
  });
}

export function throttledReply(): FakeReply {
  return jsonReply(
    429,
    { message: "Too many requests, please wait before trying again." },
    "ThrottlingException",
  );
}

export function serviceUnavailableReply(): FakeReply {
  return jsonReply(
    503,
    { message: "Bedrock is temporarily unavailable." },
    "ServiceUnavailableException",
  );
}

export function validationReply(message: string): FakeReply {
  return jsonReply(400, { message }, "ValidationException");
}

export function accessDeniedReply(): FakeReply {
  return jsonReply(
    403,
    { message: "You don't have access to the model." },
    "AccessDeniedException",
  );
}

export function inputTextOf(request: RecordedRequest): string {
  const parsed: unknown = JSON.parse(request.body);
  if (
    typeof parsed === "object" &&
    parsed !== null &&
    "inputText" in parsed &&
    typeof parsed.inputText === "string"
  ) {
    return parsed.inputText;
  }
  throw new Error("Request body has no inputText");
}

function bodyAsText(body: unknown): string {
  if (typeof body === "string") return body;
  if (body instanceof Uint8Array) return new TextDecoder().decode(body);
  return "";
}

function rejectOnAbort(signal: AbortSignal | undefined): Promise<never> {
  return new Promise((_resolve, reject) => {
    const abortError = Object.assign(new Error("Request aborted"), {
      name: "AbortError",
    });
    if (signal?.aborted) reject(abortError);
    signal?.addEventListener("abort", () => reject(abortError));
  });
}

export function createFakeBedrockHttp(responder: Responder) {
  const requests: RecordedRequest[] = [];
  let inFlight = 0;
  let peakInFlight = 0;

  const requestHandler = {
    async handle(request: FakeRequest, options?: HandleOptions) {
      const recorded: RecordedRequest = {
        method: request.method,
        hostname: request.hostname,
        path: request.path,
        headers: request.headers,
        body: bodyAsText(request.body),
      };
      requests.push(recorded);
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);
      try {
        const reply = await Promise.race([
          responder(recorded, requests.length),
          rejectOnAbort(options?.abortSignal),
        ]);
        return { response: reply };
      } finally {
        inFlight -= 1;
      }
    },
    updateHttpClientConfig() {},
    httpHandlerConfigs() {
      return {};
    },
    destroy() {},
  };

  return {
    requestHandler,
    requests,
    peakInFlight: () => peakInFlight,
  };
}

export function neverReplies(): Promise<FakeReply> {
  return new Promise<FakeReply>(() => undefined);
}
