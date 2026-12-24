import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockUpstash } from "../../helpers/mock-upstash";

vi.mock("server-only", () => ({}));

const UPSTASH_URL = "https://rate-limit.example";
const SECRET = "example-rate-limit-secret-0123456789";
const USER_ID = "0b6f1c2e-5d4a-4f7e-9a1b-3c8d2e4f6a10";
const OTHER_USER_ID = "7e2d9a4c-1f3b-4c6d-8e5a-9b0c1d2e3f40";
const REQUEST_ID = "run-now-request-0001";
const MIDNIGHT = Date.parse("2026-12-13T00:00:00.000Z");
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const RUNS_PER_HOUR = 10;

const fetchUpstash = vi.fn<typeof fetch>();

async function checkRunNow(userId = USER_ID, requestId = REQUEST_ID) {
  const { checkRunNowLimit } = await import("@/lib/rate-limit");
  return checkRunNowLimit(userId, requestId);
}

function hashed(value: string): string {
  return createHmac("sha256", SECRET).update(value).digest("hex");
}

describe("run-now rate limiting", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MIDNIGHT + 15 * MINUTE_MS);
    vi.stubEnv("DATABASE_URL", "postgresql://localhost/buzzscout_test");
    vi.stubEnv("RATE_LIMIT_SECRET", SECRET);
    vi.stubEnv("RATE_LIMIT_TRUSTED_HOPS", "1");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", UPSTASH_URL);
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "example-redis-token");
    vi.stubEnv("BETTER_AUTH_SECRET", "example-auth-secret-0123456789abcdef");
    vi.stubEnv("UNSUBSCRIBE_SECRET", "example-unsubscribe-0123456789abcdef");
    vi.stubEnv("BETTER_AUTH_URL", "https://buzzscout.example");
    vi.stubEnv("GOOGLE_CLIENT_ID", "example-google-client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "example-google-client-secret");
    vi.stubEnv("RESEND_API_KEY", "example-resend-api-key");
    vi.stubEnv("EMAIL_FROM", "BuzzScout <hello@buzzscout.example>");
    vi.stubGlobal("fetch", fetchUpstash);
  });

  afterEach(() => {
    fetchUpstash.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("allows ten runs in an hour, limits the eleventh with the wait until the hour ends, and leaves other users alone", async () => {
    mockUpstash(fetchUpstash, UPSTASH_URL);
    for (let index = 0; index < RUNS_PER_HOUR; index++) {
      await expect(checkRunNow()).resolves.toEqual({ status: "allowed" });
    }

    await expect(checkRunNow()).resolves.toEqual({
      status: "limited",
      retryAfterSeconds: (HOUR_MS - 15 * MINUTE_MS) / 1000,
    });
    await expect(checkRunNow(OTHER_USER_ID)).resolves.toEqual({
      status: "allowed",
    });

    vi.setSystemTime(MIDNIGHT + HOUR_MS);
    await expect(checkRunNow()).resolves.toEqual({ status: "allowed" });
  });

  it("sends only HMAC-hashed user identifiers to Upstash", async () => {
    const counters = mockUpstash(fetchUpstash, UPSTASH_URL);
    await checkRunNow(USER_ID);
    await checkRunNow(OTHER_USER_ID);

    const keys = [...counters.keys()];
    expect(keys).toHaveLength(2);
    expect(keys.filter((key) => key.includes(hashed(USER_ID)))).toHaveLength(1);
    expect(
      keys.filter((key) => key.includes(hashed(OTHER_USER_ID))),
    ).toHaveLength(1);
    const requests = JSON.stringify(fetchUpstash.mock.calls);
    for (const privateValue of [USER_ID, OTHER_USER_ID, SECRET, REQUEST_ID]) {
      expect(requests).not.toContain(privateValue);
    }
  });

  it("allows the run and logs the request ID when Upstash is unreachable", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchUpstash.mockRejectedValue(
      new Error(`Service unavailable for ${USER_ID}`),
    );

    await expect(checkRunNow()).resolves.toEqual({ status: "allowed" });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toEqual({
      code: "RATE_LIMIT_FAIL_OPEN",
      reason: "unavailable",
      requestId: REQUEST_ID,
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(USER_ID);
  });

  it("allows the run and logs a timeout with the request ID after the one-second Upstash timeout", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let requestStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      requestStarted = resolve;
    });
    fetchUpstash.mockImplementation(() => {
      requestStarted();
      return new Promise(() => {});
    });

    const attempt = checkRunNow();
    await Promise.race([started, attempt]);
    await vi.advanceTimersByTimeAsync(999);
    expect(warn).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(attempt).resolves.toEqual({ status: "allowed" });
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toEqual({
      code: "RATE_LIMIT_FAIL_OPEN",
      reason: "timeout",
      requestId: REQUEST_ID,
    });
  });
});
