export const API_ERRORS = {
  INVALID_JSON: { status: 400, message: "The request body is not valid JSON." },
  UNAUTHENTICATED: { status: 401, message: "Sign in to continue." },
  INVALID_ORIGIN: {
    status: 403,
    message: "This request did not come from BuzzScout.",
  },
  INVALID_CLIENT: {
    status: 403,
    message: "We couldn't verify this request. Try again later.",
  },
  NOT_FOUND: { status: 404, message: "That page was not found." },
  PROFILE_NOT_FOUND: { status: 404, message: "You have no profile yet." },
  JOB_NOT_FOUND: { status: 404, message: "That job was not found." },
  APPLICATION_NOT_FOUND: {
    status: 404,
    message: "You have no record for that job.",
  },
  SEARCH_NOT_FOUND: {
    status: 404,
    message: "That saved search was not found.",
  },
  SEARCH_RUN_NOT_FOUND: {
    status: 404,
    message: "That search run was not found.",
  },
  ONBOARDING_COMPLETE: {
    status: 409,
    message: "Onboarding is already complete.",
  },
  PROFILE_VERSION_CONFLICT: {
    status: 409,
    message:
      "Your profile changed elsewhere. Reload to see the latest version.",
  },
  CRITERIA_VERSION_CONFLICT: {
    status: 409,
    message:
      "This search changed elsewhere. Reload to see the latest criteria.",
  },
  EMAIL_NOT_VERIFIED: {
    status: 409,
    message: "Verify your email address before turning on email digests.",
  },
  NOTIFICATION_NOT_FOUND: {
    status: 404,
    message: "That notification was not found.",
  },
  SEARCH_NOT_ACTIVE: {
    status: 409,
    message: "Resume this search before running it.",
  },
  IDEMPOTENCY_KEY_REUSED: {
    status: 409,
    message: "This Idempotency-Key was already used with a different request.",
  },
  PAYLOAD_TOO_LARGE: {
    status: 413,
    message: "The request body is too large.",
  },
  UNSUPPORTED_MEDIA_TYPE: {
    status: 415,
    message: "Upload a PDF or Word (.docx) file.",
  },
  INVALID_FIELD: { status: 422, message: "Check the highlighted fields." },
  CV_ENCRYPTED: {
    status: 422,
    message: "Remove the password from your CV and try again.",
  },
  CV_NO_TEXT: {
    status: 422,
    message:
      "We couldn't find any text in your CV. If it is a scan, upload a version with selectable text.",
  },
  CV_UNREADABLE: {
    status: 422,
    message:
      "We couldn't read that file. Try saving it again as a PDF or .docx.",
  },
  RATE_LIMITED: {
    status: 429,
    message: "You have made too many requests. Try again later.",
  },
  CV_EXTRACTION_FAILED: {
    status: 502,
    message:
      "We couldn't turn your CV into search criteria. Enter them yourself instead.",
  },
  CV_EXTRACTION_UNAVAILABLE: {
    status: 503,
    message: "We couldn't read your CV right now. Try again in a few minutes.",
  },
  RATE_LIMIT_UNAVAILABLE: {
    status: 503,
    message: "BuzzScout is temporarily unavailable. Try again.",
  },
  DATABASE_UNAVAILABLE: {
    status: 503,
    message: "BuzzScout is temporarily unavailable. Try again.",
  },
} as const;

export type ApiErrorCode = keyof typeof API_ERRORS;

export type FieldDetail = { field: string; message: string };

const RESPONSE_HEADERS = { "Cache-Control": "no-store" };
const REQUEST_ID_HEADER = "x-request-id";

export function dataResponse(
  status: number,
  data: unknown,
  requestId: string,
): Response {
  return Response.json(
    { data, meta: { requestId } },
    {
      status,
      headers: { ...RESPONSE_HEADERS, [REQUEST_ID_HEADER]: requestId },
    },
  );
}

export function errorResponse(
  code: ApiErrorCode,
  requestId: string,
  details?: FieldDetail[],
): Response {
  const { status, message } = API_ERRORS[code];
  return Response.json(
    {
      error: { code, message, ...(details && { details }) },
      meta: { requestId },
    },
    {
      status,
      headers: { ...RESPONSE_HEADERS, [REQUEST_ID_HEADER]: requestId },
    },
  );
}

export function rateLimitedResponse(
  requestId: string,
  retryAfterSeconds: number,
): Response {
  const response = errorResponse("RATE_LIMITED", requestId);
  response.headers.set("Retry-After", String(retryAfterSeconds));
  return response;
}
