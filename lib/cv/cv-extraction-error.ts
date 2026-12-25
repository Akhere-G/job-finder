export type CvExtractionErrorCode =
  "throttled" | "timeout" | "unavailable" | "rejected" | "invalid_output";

const MESSAGES: Record<CvExtractionErrorCode, string> = {
  throttled: "The CV model throttled the request",
  timeout: "The CV model did not answer in time",
  unavailable: "The CV model is unavailable",
  rejected: "The CV model rejected the request",
  invalid_output: "The CV model returned output that failed validation",
};

export type CvExtractionErrorDetails = {
  httpStatus?: number;
  providerErrorName?: string;
};

export class CvExtractionError extends Error {
  readonly code: CvExtractionErrorCode;
  readonly httpStatus: number | undefined;
  readonly providerErrorName: string | undefined;

  constructor(
    code: CvExtractionErrorCode,
    details: CvExtractionErrorDetails = {},
  ) {
    super(MESSAGES[code]);
    this.name = "CvExtractionError";
    this.code = code;
    this.httpStatus = details.httpStatus;
    this.providerErrorName = details.providerErrorName;
  }
}
