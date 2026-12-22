export const API_ERRORS = {
  INVALID_JSON: { status: 400, message: "The request body is not valid JSON." },
  UNAUTHENTICATED: { status: 401, message: "Sign in to continue." },
  INVALID_ORIGIN: {
    status: 403,
    message: "This request did not come from BuzzScout.",
  },
  PROFILE_NOT_FOUND: { status: 404, message: "You have no profile yet." },
  ONBOARDING_COMPLETE: {
    status: 409,
    message: "Onboarding is already complete.",
  },
  PROFILE_VERSION_CONFLICT: {
    status: 409,
    message:
      "Your profile changed elsewhere. Reload to see the latest version.",
  },
  IDEMPOTENCY_KEY_REUSED: {
    status: 409,
    message: "This Idempotency-Key was already used with a different request.",
  },
  PAYLOAD_TOO_LARGE: {
    status: 413,
    message: "The request body is too large.",
  },
  INVALID_FIELD: { status: 422, message: "Check the highlighted fields." },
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
