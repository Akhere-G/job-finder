import "server-only";
import { randomUUID } from "node:crypto";
import {
  checkAuthAccountRateLimit,
  checkAuthRateLimit,
} from "@/lib/rate-limit";
import { authErrorResponse } from "./error-response";

const UNLIMITED_REQUESTS = new Set([
  "GET /api/auth/get-session",
  "POST /api/auth/sign-out",
  "GET /api/auth/ok",
  "GET /api/auth/error",
]);

const ACCOUNT_LIMITED_REQUESTS = new Set([
  "POST /api/auth/sign-in/email",
  "POST /api/auth/request-password-reset",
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

type Decision = Awaited<ReturnType<typeof checkAuthRateLimit>>;

function refusalFor(
  decision: Decision,
  requestId: string,
): Response | undefined {
  if (decision.status === "allowed") return;

  const headers: Record<string, string> = {};
  if (decision.status === "limited") {
    headers["Retry-After"] = String(decision.retryAfterSeconds);
  }
  return authErrorResponse(REFUSALS[decision.status], requestId, headers);
}

function requestKey(request: Request): string {
  return `${request.method} ${new URL(request.url).pathname}`;
}

export async function refuseAuthRequest(
  request: Request,
): Promise<Response | undefined> {
  if (UNLIMITED_REQUESTS.has(requestKey(request))) return;

  const requestId = randomUUID();
  const decision = await checkAuthRateLimit(
    request.headers.get("x-forwarded-for"),
    requestId,
  );
  return refusalFor(decision, requestId);
}

async function readEmail(request: Request): Promise<string | undefined> {
  let body: unknown;
  try {
    body = await request.clone().json();
  } catch {
    return;
  }
  if (typeof body !== "object" || body === null || !("email" in body)) return;
  return typeof body.email === "string" ? body.email : undefined;
}

export async function refuseAccountAttempt(
  request: Request,
): Promise<Response | undefined> {
  if (!ACCOUNT_LIMITED_REQUESTS.has(requestKey(request))) return;

  const email = await readEmail(request);
  if (!email) return;

  const requestId = randomUUID();
  const decision = await checkAuthAccountRateLimit(email, requestId);
  return refusalFor(decision, requestId);
}
