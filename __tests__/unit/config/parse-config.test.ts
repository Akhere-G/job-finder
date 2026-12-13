import { describe, expect, it } from "vitest";
import { parseConfig } from "../../../lib/config/parse-config";

const VALID_DATABASE_URL =
  "postgresql://buzzscout:password@localhost:5433/buzzscout";
const VALID_RATE_LIMIT_SECRET = "rate-limit-secret-0123456789abcdef";
const VALID_UPSTASH_REDIS_REST_URL = "https://example-upstash.upstash.io";
const VALID_UPSTASH_REDIS_REST_TOKEN = "upstash-token-value";

const SHORT_DISTINCTIVE_SECRET = "zq7-short-secret";
const DISTINCTIVE_UPSTASH_TOKEN = "tok-xk93-distinctive-upstash-token";

const REQUIRED_KEYS = [
  "DATABASE_URL",
  "RATE_LIMIT_SECRET",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
] as const;

function validEnv(): Record<string, string> {
  return {
    DATABASE_URL: VALID_DATABASE_URL,
    RATE_LIMIT_SECRET: VALID_RATE_LIMIT_SECRET,
    UPSTASH_REDIS_REST_URL: VALID_UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: VALID_UPSTASH_REDIS_REST_TOKEN,
  };
}

function configErrorMessage(env: Record<string, string>): string {
  try {
    parseConfig(env);
  } catch (error) {
    if (error instanceof Error) {
      return error.message;
    }
    throw new Error("parseConfig threw a value that is not an Error");
  }
  throw new Error("parseConfig did not throw");
}

describe("parseConfig", () => {
  it("returns the required values from a valid environment", () => {
    const config = parseConfig(validEnv());

    expect(config).toMatchObject({
      DATABASE_URL: VALID_DATABASE_URL,
      RATE_LIMIT_SECRET: VALID_RATE_LIMIT_SECRET,
      UPSTASH_REDIS_REST_URL: VALID_UPSTASH_REDIS_REST_URL,
      UPSTASH_REDIS_REST_TOKEN: VALID_UPSTASH_REDIS_REST_TOKEN,
    });
  });

  it("does not let the environment override the fixed settings", () => {
    const config = parseConfig({
      ...validEnv(),
      BOARD_FRESHNESS_HOURS: "1",
      SEARCH_DEADLINE_SECONDS: "999",
      RATE_LIMIT_TIMEOUT_MS: "1",
      SEARCH_RATE_LIMIT_PER_MINUTE: "100000",
      SEARCH_RATE_LIMIT_PER_DAY: "100000",
    });

    expect(config).toMatchObject({
      BOARD_FRESHNESS_HOURS: 24,
      SEARCH_DEADLINE_SECONDS: 12,
      RATE_LIMIT_TIMEOUT_MS: 1000,
      SEARCH_RATE_LIMIT_PER_MINUTE: 20,
      SEARCH_RATE_LIMIT_PER_DAY: 200,
    });
  });

  it("defaults to the rightmost forwarded IP hop", () => {
    expect(parseConfig(validEnv())).toHaveProperty(
      "RATE_LIMIT_TRUSTED_HOPS",
      1,
    );
  });

  it("reads a configured number of trusted hops", () => {
    expect(
      parseConfig({ ...validEnv(), RATE_LIMIT_TRUSTED_HOPS: "2" }),
    ).toHaveProperty("RATE_LIMIT_TRUSTED_HOPS", 2);
  });

  it.each(["0", "-1", "1.5", "two"])(
    "rejects an invalid trusted hop count of %s",
    (value) => {
      expect(
        configErrorMessage({ ...validEnv(), RATE_LIMIT_TRUSTED_HOPS: value }),
      ).toContain("RATE_LIMIT_TRUSTED_HOPS");
    },
  );

  it.each([
    [
      "DATABASE_URL",
      "it does not use a postgres scheme",
      "https://example.com/db",
    ],
    [
      "UPSTASH_REDIS_REST_URL",
      "it does not use https",
      "http://example.upstash.io",
    ],
    ["RATE_LIMIT_SECRET", "it is shorter than 32 characters", "a".repeat(31)],
    ["RATE_LIMIT_SECRET", "it is only whitespace", " ".repeat(32)],
  ])("rejects %s when %s", (key, _reason, value) => {
    const message = configErrorMessage({ ...validEnv(), [key]: value });

    expect(message).toMatch(/^Invalid configuration/);
    expect(message).toContain(key);
  });

  it("names every invalid key when several are missing or malformed", () => {
    const message = configErrorMessage({
      DATABASE_URL: "not-a-url",
      RATE_LIMIT_SECRET: "short",
      UPSTASH_REDIS_REST_URL: "",
    });

    expect(message).toMatch(/^Invalid configuration/);
    for (const key of REQUIRED_KEYS) {
      expect(message).toContain(key);
    }
  });

  it("never includes secret values in the error message", () => {
    const message = configErrorMessage({
      ...validEnv(),
      RATE_LIMIT_SECRET: SHORT_DISTINCTIVE_SECRET,
      UPSTASH_REDIS_REST_TOKEN: DISTINCTIVE_UPSTASH_TOKEN,
    });

    expect(message).toContain("RATE_LIMIT_SECRET");
    expect(message).not.toContain(SHORT_DISTINCTIVE_SECRET);
    expect(message).not.toContain(DISTINCTIVE_UPSTASH_TOKEN);
  });
});
