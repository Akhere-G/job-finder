export type InsightModelErrorCode =
  "throttled" | "timeout" | "unavailable" | "rejected" | "invalid_output";

const MESSAGES: Record<InsightModelErrorCode, string> = {
  throttled: "The insight model throttled the request",
  timeout: "The insight model did not answer in time",
  unavailable: "The insight model is unavailable",
  rejected: "The insight model rejected the request",
  invalid_output: "The insight model returned output that failed validation",
};

export type InsightModelErrorDetails = {
  httpStatus?: number;
  providerErrorName?: string;
};

export class InsightModelError extends Error {
  readonly code: InsightModelErrorCode;
  readonly httpStatus: number | undefined;
  readonly providerErrorName: string | undefined;

  constructor(
    code: InsightModelErrorCode,
    details: InsightModelErrorDetails = {},
  ) {
    super(MESSAGES[code]);
    this.name = "InsightModelError";
    this.code = code;
    this.httpStatus = details.httpStatus;
    this.providerErrorName = details.providerErrorName;
  }
}
