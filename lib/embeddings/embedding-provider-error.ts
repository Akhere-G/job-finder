export type EmbeddingProviderErrorCode =
  "throttled" | "timeout" | "unavailable" | "invalid_response" | "rejected";

const MESSAGES: Record<EmbeddingProviderErrorCode, string> = {
  throttled: "The embedding provider throttled the request",
  timeout: "The embedding provider did not answer in time",
  unavailable: "The embedding provider is unavailable",
  invalid_response: "The embedding provider returned an invalid response",
  rejected: "The embedding provider rejected the request",
};

export type EmbeddingProviderErrorDetails = {
  httpStatus?: number;
  providerErrorName?: string;
};

export class EmbeddingProviderError extends Error {
  readonly code: EmbeddingProviderErrorCode;
  readonly httpStatus: number | undefined;
  readonly providerErrorName: string | undefined;

  constructor(
    code: EmbeddingProviderErrorCode,
    details: EmbeddingProviderErrorDetails = {},
  ) {
    super(MESSAGES[code]);
    this.name = "EmbeddingProviderError";
    this.code = code;
    this.httpStatus = details.httpStatus;
    this.providerErrorName = details.providerErrorName;
  }
}
