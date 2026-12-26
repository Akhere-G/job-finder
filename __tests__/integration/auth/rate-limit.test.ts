import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { verifications } from "../../../db/schema";
import { mockUpstash } from "../../helpers/mock-upstash";
import {
  emptyAuthTables,
  endConnection,
  TEST_DATABASE_URL,
  testDb,
} from "../db";
import { captureLogs } from "./capture-logs";

vi.mock("server-only", () => ({}));

const BASE_URL = "https://buzzscout.example";
const UPSTASH_URL = "https://rate-limit.example";
const SECRET = "example-rate-limit-secret-0123456789";
const CLIENT_IP = "198.51.100.12";
const OTHER_IP = "203.0.113.8";
const MIDNIGHT = Date.parse("2026-12-13T00:00:00.000Z");
const AUTH_LIMIT = 60;
const ACCOUNT_LIMIT = 10;
const TARGET_EMAIL = "victim@example.com";
const UPSTASH_TIMEOUT_MS = 1000;
const BODY_LIMIT_BYTES = 8192;

type Endpoint = { method: "GET" | "POST"; path: string };

const SIGN_IN: Endpoint = { method: "POST", path: "/sign-in/email" };
const PASSWORD_RESET_REQUEST: Endpoint = {
  method: "POST",
  path: "/request-password-reset",
};
const LIMITED_ENDPOINTS: Endpoint[] = [
  SIGN_IN,
  { method: "POST", path: "/sign-in/social" },
  { method: "POST", path: "/sign-up/email" },
  { method: "POST", path: "/request-password-reset" },
  { method: "POST", path: "/reset-password" },
  { method: "POST", path: "/send-verification-email" },
  {
    method: "GET",
    path: "/reset-password/unknown-token?callbackURL=%2Freset-password",
  },
  { method: "GET", path: "/verify-email?token=unknown-token" },
  { method: "GET", path: "/callback/google" },
];
const EXEMPT_ENDPOINTS: Endpoint[] = [
  { method: "GET", path: "/get-session" },
  { method: "POST", path: "/sign-out" },
  { method: "GET", path: "/ok" },
  { method: "GET", path: "/error" },
];

const fetchUpstash = vi.fn<typeof fetch>();

async function send(
  { method, path }: Endpoint,
  forwardedFor: string | null = CLIENT_IP,
  body = "{}",
) {
  const route = await import("../../../app/api/auth/[...all]/route");
  const headers = new Headers({ origin: BASE_URL });
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);
  if (method === "POST") headers.set("content-type", "application/json");
  const request = new NextRequest(`${BASE_URL}/api/auth${path}`, {
    method,
    headers,
    body: method === "POST" ? body : undefined,
  });
  return route[method](request);
}

function socialSignInBody(note: string) {
  return JSON.stringify({
    provider: "google",
    callbackURL: "/searches",
    additionalData: { note },
  });
}

const OVERSIZE_BODY = socialSignInBody("é".repeat(BODY_LIMIT_BYTES / 2));
const LARGEST_BODY = socialSignInBody(
  "a".repeat(BODY_LIMIT_BYTES - Buffer.byteLength(socialSignInBody(""))),
);

async function spend(count: number, forwardedFor = CLIENT_IP) {
  for (let index = 0; index < count; index++) {
    expect((await send(SIGN_IN, forwardedFor)).status).not.toBe(429);
  }
}

async function expectRefusal(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("x-request-id")).toBeTruthy();
  expect(await response.json()).toEqual({ code, message: expect.any(String) });
}

describe("auth route request limits", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MIDNIGHT);
    vi.stubEnv("DATABASE_URL", TEST_DATABASE_URL);
    vi.stubEnv("RATE_LIMIT_SECRET", SECRET);
    vi.stubEnv("RATE_LIMIT_TRUSTED_HOPS", "1");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", UPSTASH_URL);
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "example-redis-token");
    vi.stubEnv("BETTER_AUTH_SECRET", "example-auth-secret-0123456789abcdef");
    vi.stubEnv("UNSUBSCRIBE_SECRET", "example-unsubscribe-0123456789abcdef");
    vi.stubEnv("BETTER_AUTH_URL", BASE_URL);
    vi.stubEnv("GOOGLE_CLIENT_ID", "example-google-client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "example-google-client-secret");
    vi.stubEnv("RESEND_API_KEY", "example-resend-api-key");
    vi.stubEnv("EMAIL_FROM", "BuzzScout <hello@buzzscout.example>");
    vi.stubGlobal("fetch", fetchUpstash);
    await import("../../../app/api/auth/[...all]/route");
  });

  afterEach(() => {
    fetchUpstash.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  afterAll(endConnection);

  it("returns 413 and stores nothing for a body over 8 KB, but accepts one of exactly 8 KB", async () => {
    mockUpstash(fetchUpstash, UPSTASH_URL);
    await emptyAuthTables();
    const endpoint: Endpoint = { method: "POST", path: "/sign-in/social" };

    const refused = await send(endpoint, CLIENT_IP, OVERSIZE_BODY);

    await expectRefusal(refused, 413, "BODY_TOO_LARGE");
    expect(await testDb.select().from(verifications)).toEqual([]);

    const accepted = await send(endpoint, CLIENT_IP, LARGEST_BODY);

    expect(accepted.status).toBe(200);
    expect(await testDb.select().from(verifications)).toHaveLength(1);
  });

  it("applies the body limit to sign-out, which is exempt from the rate limit", async () => {
    const response = await send(
      { method: "POST", path: "/sign-out" },
      CLIENT_IP,
      OVERSIZE_BODY,
    );

    await expectRefusal(response, 413, "BODY_TOO_LARGE");
  });

  it.each(LIMITED_ENDPOINTS)(
    "counts $method $path in the shared 60-per-minute bucket and returns 429",
    async (endpoint) => {
      mockUpstash(fetchUpstash, UPSTASH_URL);
      await spend(AUTH_LIMIT - 1);
      expect((await send(endpoint)).status).not.toBe(429);

      vi.setSystemTime(MIDNIGHT + 20_000);
      const blocked = await send(endpoint);

      expect(blocked.headers.get("retry-after")).toBe("40");
      await expectRefusal(blocked, 429, "RATE_LIMITED");
    },
  );

  it.each([SIGN_IN, PASSWORD_RESET_REQUEST])(
    "refuses the 11th $path for one address within 15 minutes, whatever the IP",
    async (endpoint) => {
      mockUpstash(fetchUpstash, UPSTASH_URL);
      const attempt = (email: string, index: number) =>
        send(
          endpoint,
          `192.0.2.${index + 1}`,
          JSON.stringify({
            email,
            password: "wrong-password-1234",
            redirectTo: "/",
          }),
        );
      for (let index = 0; index < ACCOUNT_LIMIT; index++) {
        expect((await attempt(TARGET_EMAIL, index)).status).not.toBe(429);
      }

      vi.setSystemTime(MIDNIGHT + 60_000);
      const blocked = await attempt(" Victim@Example.com ", ACCOUNT_LIMIT);

      expect(blocked.headers.get("retry-after")).toBe("840");
      await expectRefusal(blocked, 429, "RATE_LIMITED");
      expect(
        (await attempt("someone-else@example.com", ACCOUNT_LIMIT)).status,
      ).not.toBe(429);
    },
  );

  it("keys the account limit by an HMAC of the address, never the address itself", async () => {
    const counters = mockUpstash(fetchUpstash, UPSTASH_URL);

    await send(
      SIGN_IN,
      CLIENT_IP,
      JSON.stringify({ email: TARGET_EMAIL, password: "wrong-password-1234" }),
    );

    const identifier = createHmac("sha256", SECRET)
      .update(TARGET_EMAIL)
      .digest("hex");
    expect(
      [...counters.keys()].filter((key) => key.includes(identifier)),
    ).toHaveLength(1);
    expect(JSON.stringify(fetchUpstash.mock.calls)).not.toContain(TARGET_EMAIL);
  });

  it("limits each client IP separately and sends Upstash only HMAC identifiers", async () => {
    const counters = mockUpstash(fetchUpstash, UPSTASH_URL);
    await spend(AUTH_LIMIT);

    expect((await send(SIGN_IN)).status).toBe(429);
    expect((await send(SIGN_IN, OTHER_IP)).status).not.toBe(429);

    for (const ip of [CLIENT_IP, OTHER_IP]) {
      const identifier = createHmac("sha256", SECRET).update(ip).digest("hex");
      expect(
        [...counters.keys()].filter((key) => key.includes(identifier)),
      ).toHaveLength(1);
    }
    const requests = JSON.stringify(fetchUpstash.mock.calls);
    for (const privateValue of [CLIENT_IP, OTHER_IP, SECRET]) {
      expect(requests).not.toContain(privateValue);
    }
  });

  it.each([null, "not-an-ip"])(
    "returns 400 without counting when the client address is %s",
    async (forwardedFor) => {
      const logged = captureLogs();

      const response = await send(SIGN_IN, forwardedFor);

      await expectRefusal(response, 400, "INVALID_CLIENT");
      expect(fetchUpstash).not.toHaveBeenCalled();
      expect(logged()).not.toContain("not-an-ip");
    },
  );

  it("fails closed with 503 when Upstash errors and logs without IPs", async () => {
    const logged = captureLogs();
    fetchUpstash.mockRejectedValue(
      new Error(`Service unavailable at ${CLIENT_IP}`),
    );

    const response = await send(SIGN_IN);

    await expectRefusal(response, 503, "RATE_LIMIT_UNAVAILABLE");
    expect(logged()).not.toBe("");
    expect(logged()).not.toContain(CLIENT_IP);
  });

  it("fails closed with 503 when Upstash does not answer within one second", async () => {
    vi.useFakeTimers();
    const logged = captureLogs();
    let requestStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      requestStarted = resolve;
    });
    fetchUpstash.mockImplementation(() => {
      requestStarted();
      return new Promise(() => {});
    });
    let answered = false;

    const attempt = send(SIGN_IN).then((response) => {
      answered = true;
      return response;
    });
    await Promise.race([started, attempt]);
    await vi.advanceTimersByTimeAsync(UPSTASH_TIMEOUT_MS - 1);
    expect(answered).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await expectRefusal(await attempt, 503, "RATE_LIMIT_UNAVAILABLE");
    expect(logged()).not.toContain(CLIENT_IP);
  });

  it.each(EXEMPT_ENDPOINTS)(
    "serves $method $path without consulting Upstash, even while it is down",
    async (endpoint) => {
      fetchUpstash.mockRejectedValue(new Error("Service unavailable"));

      const response = await send(endpoint);

      expect(response.status).toBeLessThan(400);
      expect(fetchUpstash).not.toHaveBeenCalled();
    },
  );
});
