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

type SearchRateLimit =
  | { status: "allowed" }
  | { status: "invalid-client" }
  | { status: "limited"; retryAfterSeconds: number };

function readClientIp(forwardedFor: string | null): string | undefined {
  const ip = forwardedFor
    ?.split(",")
    .at(-config.RATE_LIMIT_TRUSTED_HOPS)
    ?.trim();
  if (!ip || ip.includes("%")) return;

  const family = isIP(ip);
  if (family === 4) return ip;
  if (family === 6) return new URL(`http://[${ip}]/`).hostname.slice(1, -1);
}

function allowAfterServiceFailure(
  reason: "timeout" | "unavailable",
): SearchRateLimit {
  console.warn(
    JSON.stringify({
      code: "RATE_LIMIT_FAIL_OPEN",
      reason,
      requestId: randomUUID(),
    }),
  );
  return { status: "allowed" };
}

export async function checkSearchRateLimit(
  forwardedFor: string | null,
): Promise<SearchRateLimit> {
  const ip = readClientIp(forwardedFor);
  if (!ip) return { status: "invalid-client" };

  const identifier = createHmac("sha256", config.RATE_LIMIT_SECRET)
    .update(ip)
    .digest("hex");

  try {
    const limits = await Promise.all([
      minute.limit(identifier),
      day.limit(identifier),
    ]);

    if (limits.some((limit) => limit.reason === "timeout")) {
      return allowAfterServiceFailure("timeout");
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
    return allowAfterServiceFailure(
      error instanceof DOMException && error.name === "TimeoutError"
        ? "timeout"
        : "unavailable",
    );
  }
}
