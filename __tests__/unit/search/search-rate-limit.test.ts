import { createHmac } from "node:crypto";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockUpstash } from "../../helpers/mock-upstash";

vi.mock("server-only", () => ({}));

const UPSTASH_URL = "https://rate-limit.example";
const SECRET = "example-rate-limit-secret-0123456789";
const CLIENT_IP = "198.51.100.12";
const OTHER_IP = "203.0.113.8";
const PROXY_IP = "192.0.2.26";
const MIDNIGHT = Date.parse("2026-12-13T00:00:00.000Z");
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const RESULTS_URL = "https://buzzscout.example/search?roles=Backend+Engineer";

const fetchUpstash = vi.fn<typeof fetch>();

async function search(forwardedFor = CLIENT_IP, url = RESULTS_URL) {
  const { proxy } = await import("@/proxy");
  return proxy(
    new NextRequest(url, { headers: { "x-forwarded-for": forwardedFor } }),
  );
}

describe("guest search rate limiting", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MIDNIGHT);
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

  it("counts each page or sort request as one search", async () => {
    mockUpstash(fetchUpstash, UPSTASH_URL);
    const pagedUrl = `${RESULTS_URL}&sort=newest&page=2`;
    for (let index = 0; index < 20; index++) {
      expect((await search(CLIENT_IP, pagedUrl)).status).toBe(200);
    }

    expect((await search(CLIENT_IP, pagedUrl)).status).toBe(429);
  });

  it("returns 429 with Retry-After after 20 searches in one minute and resets at the boundary", async () => {
    mockUpstash(fetchUpstash, UPSTASH_URL);
    for (let index = 0; index < 20; index++) {
      expect((await search()).status).toBe(200);
    }

    vi.setSystemTime(MIDNIGHT + MINUTE_MS - 1);
    const blocked = await search();
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("1");

    vi.setSystemTime(MIDNIGHT + MINUTE_MS);
    expect((await search()).status).toBe(200);
  });

  it("returns 429 on the 201st daily search and waits for both windows to reset", async () => {
    mockUpstash(fetchUpstash, UPSTASH_URL);
    for (let minute = 0; minute < 10; minute++) {
      vi.setSystemTime(MIDNIGHT + minute * MINUTE_MS);
      for (let index = 0; index < 20; index++) {
        expect((await search()).status).toBe(200);
      }
    }

    const blocked = await search();
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe(
      String((DAY_MS - 9 * MINUTE_MS) / 1000),
    );

    vi.setSystemTime(MIDNIGHT + DAY_MS - 1);
    expect((await search()).status).toBe(429);

    vi.setSystemTime(MIDNIGHT + DAY_MS);
    expect((await search()).status).toBe(200);
  });

  it("keeps forwarded prefixes out of each client's quota and sends only HMAC identifiers", async () => {
    const counters = mockUpstash(fetchUpstash, UPSTASH_URL);
    for (let index = 0; index < 20; index++) {
      expect((await search(`${OTHER_IP}, ${CLIENT_IP}`)).status).toBe(200);
    }

    expect((await search(`${PROXY_IP}, ${CLIENT_IP}`)).status).toBe(429);
    expect((await search(OTHER_IP)).status).toBe(200);

    const keyFor = (ip: string) =>
      createHmac("sha256", SECRET).update(ip).digest("hex");
    const redisKeys = [...counters.keys()];
    expect(
      redisKeys.filter((key) => key.includes(keyFor(CLIENT_IP))),
    ).toHaveLength(2);
    expect(
      redisKeys.filter((key) => key.includes(keyFor(OTHER_IP))),
    ).toHaveLength(2);
    const requests = JSON.stringify(fetchUpstash.mock.calls);
    for (const privateValue of [CLIENT_IP, OTHER_IP, PROXY_IP, SECRET]) {
      expect(requests).not.toContain(privateValue);
    }
  });

  it("gives every address in one IPv6 /64 a single shared quota", async () => {
    const counters = mockUpstash(fetchUpstash, UPSTASH_URL);
    for (let index = 0; index < 20; index++) {
      expect((await search("2001:db8:1:2::10")).status).toBe(200);
    }

    expect((await search("2001:DB8:1:2:aaaa:bbbb:cccc:1")).status).toBe(429);
    expect((await search("2001:db8:1:3::10")).status).toBe(200);

    const prefixKey = createHmac("sha256", SECRET)
      .update("2001:db8:1:2::/64")
      .digest("hex");
    expect(
      [...counters.keys()].filter((key) => key.includes(prefixKey)),
    ).toHaveLength(2);
  });

  it("counts an IPv4-mapped IPv6 address as its IPv4 address", async () => {
    const counters = mockUpstash(fetchUpstash, UPSTASH_URL);
    for (let index = 0; index < 20; index++) {
      expect((await search(CLIENT_IP)).status).toBe(200);
    }

    expect((await search(`::ffff:${CLIENT_IP}`)).status).toBe(429);
    expect((await search("::ffff:203.0.113.8")).status).toBe(200);

    const ipv4Key = createHmac("sha256", SECRET)
      .update(CLIENT_IP)
      .digest("hex");
    expect(
      [...counters.keys()].filter((key) => key.includes(ipv4Key)),
    ).toHaveLength(2);
  });

  it("uses the configured trusted hop and does not fall back to another forwarded address", async () => {
    vi.stubEnv("RATE_LIMIT_TRUSTED_HOPS", "2");
    const counters = mockUpstash(fetchUpstash, UPSTASH_URL);

    expect(
      (await search(`${OTHER_IP}, ${CLIENT_IP}, ${PROXY_IP}`)).status,
    ).toBe(200);
    const identifier = createHmac("sha256", SECRET)
      .update(CLIENT_IP)
      .digest("hex");
    expect([...counters.keys()].every((key) => key.includes(identifier))).toBe(
      true,
    );
    fetchUpstash.mockClear();

    const { checkSearchRateLimit } = await import("@/lib/rate-limit");
    await expect(checkSearchRateLimit(PROXY_IP)).resolves.toEqual({
      status: "invalid-client",
    });
    await expect(
      checkSearchRateLimit(`${OTHER_IP}, invalid, ${PROXY_IP}`),
    ).resolves.toEqual({
      status: "invalid-client",
    });
    expect(fetchUpstash).not.toHaveBeenCalled();
  });

  it("allows searches when Upstash is unreachable and logs without IPs or upstream errors", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchUpstash.mockRejectedValue(
      new Error(`Service unavailable at ${CLIENT_IP}`),
    );

    expect((await search()).status).toBe(200);
    expect(fetchUpstash).toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain(CLIENT_IP);
  });

  it("allows searches after the one-second Upstash timeout and logs the failure", async () => {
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

    const attempt = search();
    await Promise.race([started, attempt]);
    await vi.advanceTimersByTimeAsync(999);
    expect(warn).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect((await attempt).status).toBe(200);
    expect(warn).toHaveBeenCalled();
  });

  it("does not consume a search quota for invalid or missing criteria", async () => {
    mockUpstash(fetchUpstash, UPSTASH_URL);

    expect(
      (await search(CLIENT_IP, "https://buzzscout.example/search")).status,
    ).toBe(200);
    expect(
      (await search(CLIENT_IP, `${RESULTS_URL}&workMode=invalid`)).status,
    ).toBe(200);
    expect(fetchUpstash).not.toHaveBeenCalled();
  });

  it("counts a job detail view that carries search criteria against the same limit", async () => {
    const { config } = await import("@/proxy");
    const detailUrl =
      "https://buzzscout.example/jobs/10000000-0000-4000-8000-000000000001?roles=Backend+Engineer";

    expect(unstable_doesMiddlewareMatch({ config, url: detailUrl })).toBe(true);
  });

  it("limits the search page and links a blocked search back to a blank form", async () => {
    const { config } = await import("@/proxy");
    mockUpstash(fetchUpstash, UPSTASH_URL);
    for (let index = 0; index < 20; index++) await search();

    const blocked = await search();

    expect(unstable_doesMiddlewareMatch({ config, url: RESULTS_URL })).toBe(
      true,
    );
    expect(blocked.status).toBe(429);
    expect(await blocked.text()).toContain(
      '<a href="/search">Back to search</a>',
    );
  });
});
