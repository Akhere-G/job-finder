import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockUpstash } from "../../helpers/mock-upstash";

vi.mock("server-only", () => ({}));

const UPSTASH_URL = "https://rate-limit.example";
const SECRET = "example-rate-limit-secret-0123456789";
const CLIENT_IP = "198.51.100.12";
const OTHER_IP = "203.0.113.8";
const USER_ID = "0b6f1c2e-5d4a-4f7e-9a1b-3c8d2e4f6a10";
const REQUEST_ID = "cv-import-request-0001";
const MIDNIGHT = Date.parse("2026-12-13T00:00:00.000Z");
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const NOW = MIDNIGHT + 15 * MINUTE_MS;
const IMPORTS_PER_HOUR_PER_IP = 5;
const IMPORTS_PER_DAY_PER_USER = 20;
const IP_PREFIX = "buzzscout:cv:ip:hour";
const USER_PREFIX = "buzzscout:cv:user:day";

const fetchUpstash = vi.fn<typeof fetch>();

async function checkImport(
  forwardedFor: string | null = CLIENT_IP,
  userId: string | null = null,
) {
  const { checkCvImportLimit } = await import("@/lib/rate-limit");
  return checkCvImportLimit(forwardedFor, userId, REQUEST_ID);
}

function hashed(value: string): string {
  return createHmac("sha256", SECRET).update(value).digest("hex");
}

function documentationIp(index: number): string {
  return `192.0.2.${index + 1}`;
}

describe("CV import rate limiting", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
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

  it("allows five guest imports an hour per IP, limits the sixth until the hour ends, and leaves other IPs alone", async () => {
    const counters = mockUpstash(fetchUpstash, UPSTASH_URL);
    for (let index = 0; index < IMPORTS_PER_HOUR_PER_IP; index++) {
      await expect(checkImport()).resolves.toEqual({ status: "allowed" });
    }

    await expect(checkImport()).resolves.toEqual({
      status: "limited",
      retryAfterSeconds: (HOUR_MS - 15 * MINUTE_MS) / 1000,
    });
    await expect(checkImport(OTHER_IP)).resolves.toEqual({
      status: "allowed",
    });

    const keys = [...counters.keys()];
    expect(keys.some((key) => key.startsWith(IP_PREFIX))).toBe(true);
    expect(keys.some((key) => key.startsWith(USER_PREFIX))).toBe(false);
  });

  it("limits a signed-in user to twenty imports a day across IPs until the day ends", async () => {
    mockUpstash(fetchUpstash, UPSTASH_URL);
    for (let index = 0; index < IMPORTS_PER_DAY_PER_USER; index++) {
      const ip = documentationIp(Math.floor(index / IMPORTS_PER_HOUR_PER_IP));
      await expect(checkImport(ip, USER_ID)).resolves.toEqual({
        status: "allowed",
      });
    }

    await expect(checkImport(OTHER_IP, USER_ID)).resolves.toEqual({
      status: "limited",
      retryAfterSeconds: (DAY_MS - 15 * MINUTE_MS) / 1000,
    });
    await expect(checkImport(OTHER_IP)).resolves.toEqual({
      status: "allowed",
    });
  });

  it("sends only HMAC-hashed IPs and user IDs to Upstash", async () => {
    const counters = mockUpstash(fetchUpstash, UPSTASH_URL);
    await checkImport(CLIENT_IP, USER_ID);

    const keys = [...counters.keys()];
    expect(
      keys.filter(
        (key) => key.startsWith(IP_PREFIX) && key.includes(hashed(CLIENT_IP)),
      ),
    ).toHaveLength(1);
    expect(
      keys.filter(
        (key) => key.startsWith(USER_PREFIX) && key.includes(hashed(USER_ID)),
      ),
    ).toHaveLength(1);
    const requests = JSON.stringify(fetchUpstash.mock.calls);
    for (const privateValue of [CLIENT_IP, USER_ID, SECRET, REQUEST_ID]) {
      expect(requests).not.toContain(privateValue);
    }
  });

  it.each([
    ["no forwarded header", null],
    ["an unreadable forwarded address", "not-an-ip"],
  ])(
    "refuses a client with %s without calling Upstash",
    async (_case, forwardedFor) => {
      mockUpstash(fetchUpstash, UPSTASH_URL);

      await expect(checkImport(forwardedFor, USER_ID)).resolves.toEqual({
        status: "invalid-client",
      });
      expect(fetchUpstash).not.toHaveBeenCalled();
    },
  );

  it("fails closed and logs the request ID when Upstash is unreachable", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchUpstash.mockRejectedValue(new Error(`Unavailable for ${CLIENT_IP}`));

    await expect(checkImport(CLIENT_IP, USER_ID)).resolves.toEqual({
      status: "unavailable",
    });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toEqual({
      code: "RATE_LIMIT_FAIL_CLOSED",
      reason: "unavailable",
      requestId: REQUEST_ID,
    });
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).not.toContain(CLIENT_IP);
    expect(logged).not.toContain(USER_ID);
  });
});
