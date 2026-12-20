import "server-only";
import { randomUUID } from "node:crypto";
import { checkAuthRateLimit } from "@/lib/rate-limit";
import { authErrorResponse } from "./error-response";

const UNLIMITED_REQUESTS = new Set([
  "GET /api/auth/get-session",
  "POST /api/auth/sign-out",
  "GET /api/auth/ok",
  "GET /api/auth/error",
]);

const REFUSALS = {
  limited: {
    status: 429,
    code: "RATE_LIMITED",
    message: "Too many attempts. Try again shortly.",
  },
  unavailable: {
    status: 503,
    code: "RATE_LIMIT_UNAVAILABLE",
    message: "We couldn’t process this request. Try again later.",
  },
  "invalid-client": {
    status: 400,
    code: "INVALID_CLIENT",
    message: "We couldn’t verify this request. Try again later.",
  },
};

export async function refuseAuthRequest(
  request: Request,
): Promise<Response | undefined> {
  const { pathname } = new URL(request.url);
  if (UNLIMITED_REQUESTS.has(`${request.method} ${pathname}`)) return;

  const requestId = randomUUID();
  const decision = await checkAuthRateLimit(
    request.headers.get("x-forwarded-for"),
    requestId,
  );
  if (decision.status === "allowed") return;

  const headers: Record<string, string> = {};
  if (decision.status === "limited") {
    headers["Retry-After"] = String(decision.retryAfterSeconds);
  }
  return authErrorResponse(REFUSALS[decision.status], requestId, headers);
}
