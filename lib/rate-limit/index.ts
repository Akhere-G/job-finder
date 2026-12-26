import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { config } from "@/lib/config";

const redis = new Redis({
  url: config.UPSTASH_REDIS_REST_URL,
  token: config.UPSTASH_REDIS_REST_TOKEN,
  retry: false,
  signal: () => AbortSignal.timeout(config.RATE_LIMIT_TIMEOUT_MS),
  enableTelemetry: false,
});

const settings = {
  redis,
  timeout: config.RATE_LIMIT_TIMEOUT_MS,
  analytics: false,
  ephemeralCache: false as const,
  enableTelemetry: false,
};
const MS_PER_SECOND = 1000;
const MIN_RETRY_AFTER_SECONDS = 1;

const minute = new Ratelimit({
  ...settings,
  prefix: "buzzscout:search:minute",
  limiter: Ratelimit.fixedWindow(config.SEARCH_RATE_LIMIT_PER_MINUTE, "1 m"),
});

const day = new Ratelimit({
  ...settings,
  prefix: "buzzscout:search:day",
  limiter: Ratelimit.fixedWindow(config.SEARCH_RATE_LIMIT_PER_DAY, "1 d"),
});

const authMinute = new Ratelimit({
  ...settings,
  prefix: "buzzscout:auth:minute",
  limiter: Ratelimit.fixedWindow(config.AUTH_RATE_LIMIT_PER_MINUTE, "1 m"),
});

const authAccount = new Ratelimit({
  ...settings,
  prefix: "buzzscout:auth:account",
  limiter: Ratelimit.fixedWindow(
    config.AUTH_ACCOUNT_RATE_LIMIT_PER_15_MINUTES,
    "15 m",
  ),
});

const cvImportIpHour = new Ratelimit({
  ...settings,
  prefix: "buzzscout:cv:ip:hour",
  limiter: Ratelimit.fixedWindow(config.CV_IMPORT_RATE_LIMIT_PER_HOUR, "1 h"),
});

const cvImportUserDay = new Ratelimit({
  ...settings,
  prefix: "buzzscout:cv:user:day",
  limiter: Ratelimit.fixedWindow(
    config.CV_IMPORT_USER_RATE_LIMIT_PER_DAY,
    "1 d",
  ),
});

type Allowance =
  { status: "allowed" } | { status: "limited"; retryAfterSeconds: number };

type RateLimit = Allowance | { status: "invalid-client" };

type FailureReason = "timeout" | "unavailable";

type LimitCheck = Allowance | { status: "failed"; reason: FailureReason };

type AuthRateLimit = RateLimit | { status: "unavailable" };

const IPV6_HEXTETS = 8;
const IPV6_PREFIX_HEXTETS = 4;
const IPV4_MAPPED_IPV6 = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/;
const BYTE_BITS = 8;
const BYTE_MASK = 0xff;
const HEX_RADIX = 16;

function hextetToOctets(hextet: string): string {
  const value = Number.parseInt(hextet, HEX_RADIX);
  return `${value >> BYTE_BITS}.${value & BYTE_MASK}`;
}

function expandIpv6(ip: string): string[] {
  const [head, tail] = ip.split("::");
  const headHextets = head ? head.split(":") : [];
  const tailHextets = tail ? tail.split(":") : [];
  const hextets = [...headHextets];
  const missing = IPV6_HEXTETS - headHextets.length - tailHextets.length;
  for (let index = 0; index < missing; index++) hextets.push("0");
  hextets.push(...tailHextets);
  return hextets;
}

function toClientKey(ipv6: string): string {
  const normalised = new URL(`http://[${ipv6}]/`).hostname.slice(1, -1);
  const mapped = IPV4_MAPPED_IPV6.exec(normalised);
  if (mapped)
    return `${hextetToOctets(mapped[1])}.${hextetToOctets(mapped[2])}`;

  const prefix = expandIpv6(normalised).slice(0, IPV6_PREFIX_HEXTETS);
  return `${prefix.join(":")}::/64`;
}

function readClientKey(forwardedFor: string | null): string | undefined {
  const ip = forwardedFor
    ?.split(",")
    .at(-config.RATE_LIMIT_TRUSTED_HOPS)
    ?.trim();
  if (!ip || ip.includes("%")) return;

  const family = isIP(ip);
  if (family === 4) return ip;
  if (family === 6) return toClientKey(ip);
}

function hashIdentifier(value: string): string {
  return createHmac("sha256", config.RATE_LIMIT_SECRET)
    .update(value)
    .digest("hex");
}

function identifyClient(forwardedFor: string | null): string | undefined {
  const key = readClientKey(forwardedFor);
  if (key) return hashIdentifier(key);
}

async function checkLimits(
  identifier: string,
  limiters: Ratelimit[],
): Promise<LimitCheck> {
  try {
    const limits = await Promise.all(
      limiters.map((limiter) => limiter.limit(identifier)),
    );

    if (limits.some((limit) => limit.reason === "timeout")) {
      return { status: "failed", reason: "timeout" };
    }

    const denied = limits.filter((limit) => !limit.success);
    if (!denied.length) return { status: "allowed" };

    const reset = Math.max(...denied.map((limit) => limit.reset));
    return {
      status: "limited",
      retryAfterSeconds: Math.max(
        MIN_RETRY_AFTER_SECONDS,
        Math.ceil((reset - Date.now()) / MS_PER_SECOND),
      ),
    };
  } catch (error) {
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError";
    return { status: "failed", reason: timedOut ? "timeout" : "unavailable" };
  }
}

async function checkClientLimits(
  forwardedFor: string | null,
  limiters: Ratelimit[],
): Promise<LimitCheck | { status: "invalid-client" }> {
  const identifier = identifyClient(forwardedFor);
  if (!identifier) return { status: "invalid-client" };
  return checkLimits(identifier, limiters);
}

function logServiceFailure(
  code: "RATE_LIMIT_FAIL_OPEN" | "RATE_LIMIT_FAIL_CLOSED",
  reason: FailureReason,
  requestId: string,
): void {
  console.warn(JSON.stringify({ code, reason, requestId }));
}

export async function checkSearchRateLimit(
  forwardedFor: string | null,
): Promise<RateLimit> {
  const check = await checkClientLimits(forwardedFor, [minute, day]);
  if (check.status !== "failed") return check;

  logServiceFailure("RATE_LIMIT_FAIL_OPEN", check.reason, randomUUID());
  return { status: "allowed" };
}

export async function checkAuthRateLimit(
  forwardedFor: string | null,
  requestId: string,
): Promise<AuthRateLimit> {
  const check = await checkClientLimits(forwardedFor, [authMinute]);
  if (check.status !== "failed") return check;

  logServiceFailure("RATE_LIMIT_FAIL_CLOSED", check.reason, requestId);
  return { status: "unavailable" };
}

export async function checkAuthAccountRateLimit(
  email: string,
  requestId: string,
): Promise<AuthRateLimit> {
  const identifier = hashIdentifier(email.trim().toLowerCase());
  const check = await checkLimits(identifier, [authAccount]);
  if (check.status !== "failed") return check;

  logServiceFailure("RATE_LIMIT_FAIL_CLOSED", check.reason, requestId);
  return { status: "unavailable" };
}

export type CvImportAllowance = AuthRateLimit;

export async function checkCvImportLimit(
  forwardedFor: string | null,
  userId: string | null,
  requestId: string,
): Promise<CvImportAllowance> {
  const clientId = identifyClient(forwardedFor);
  if (!clientId) return { status: "invalid-client" };

  const checks = [checkLimits(clientId, [cvImportIpHour])];
  if (userId)
    checks.push(checkLimits(hashIdentifier(userId), [cvImportUserDay]));
  const results = await Promise.all(checks);

  const failed = results.find((result) => result.status === "failed");
  if (failed?.status === "failed") {
    logServiceFailure("RATE_LIMIT_FAIL_CLOSED", failed.reason, requestId);
    return { status: "unavailable" };
  }

  let longestWait = 0;
  for (const result of results) {
    if (result.status === "limited") {
      longestWait = Math.max(longestWait, result.retryAfterSeconds);
    }
  }
  if (longestWait > 0) {
    return { status: "limited", retryAfterSeconds: longestWait };
  }
  return { status: "allowed" };
}
