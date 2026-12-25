import { describe, expect, it } from "vitest";
import { parseConfig } from "../../../lib/config/parse-config";

const VALID_DATABASE_URL =
  "postgresql://buzzscout:password@localhost:5433/buzzscout";
const VALID_RATE_LIMIT_SECRET = "rate-limit-secret-0123456789abcdef";
const VALID_UPSTASH_REDIS_REST_URL = "https://example-upstash.upstash.io";
const VALID_UPSTASH_REDIS_REST_TOKEN = "upstash-token-value";
const VALID_BETTER_AUTH_SECRET = "better-auth-secret-0123456789abcdef";
const VALID_BETTER_AUTH_URL = "https://buzzscout.example";
const VALID_GOOGLE_CLIENT_ID = "google-client-id.apps.example";
const VALID_GOOGLE_CLIENT_SECRET = "google-client-secret-value";
const VALID_RESEND_API_KEY = "re_valid_resend_api_key";
const VALID_EMAIL_FROM = "BuzzScout <hello@buzzscout.example>";
const VALID_UNSUBSCRIBE_SECRET = "u".repeat(40);
const VALID_QUEUE_URL =
  "https://sqs.eu-west-2.amazonaws.com/123456789012/buzzscout-production-search-run-requests";
const VALID_DISPATCH_ROLE_ARN =
  "arn:aws:iam::123456789012:role/buzzscout-production-web-dispatch";

const SHORT_DISTINCTIVE_SECRET = "zq7-short-secret";
const DISTINCTIVE_UPSTASH_TOKEN = "tok-xk93-distinctive-upstash-token";
const SHORT_DISTINCTIVE_AUTH_SECRET = "qv4-short-auth-secret";
const DISTINCTIVE_RESEND_API_KEY = "re_distinctive_resend_key_pm58";
const DISTINCTIVE_GOOGLE_CLIENT_SECRET = "gcs-distinctive-google-secret-wd21";

const REQUIRED_KEYS = [
  "DATABASE_URL",
  "RATE_LIMIT_SECRET",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "UNSUBSCRIBE_SECRET",
] as const;

function validEnv(): Record<string, string> {
  return {
    DATABASE_URL: VALID_DATABASE_URL,
    RATE_LIMIT_SECRET: VALID_RATE_LIMIT_SECRET,
    UPSTASH_REDIS_REST_URL: VALID_UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: VALID_UPSTASH_REDIS_REST_TOKEN,
    BETTER_AUTH_SECRET: VALID_BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: VALID_BETTER_AUTH_URL,
    GOOGLE_CLIENT_ID: VALID_GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: VALID_GOOGLE_CLIENT_SECRET,
    RESEND_API_KEY: VALID_RESEND_API_KEY,
    EMAIL_FROM: VALID_EMAIL_FROM,
    UNSUBSCRIBE_SECRET: VALID_UNSUBSCRIBE_SECRET,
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
      BETTER_AUTH_SECRET: VALID_BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: VALID_BETTER_AUTH_URL,
      GOOGLE_CLIENT_ID: VALID_GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: VALID_GOOGLE_CLIENT_SECRET,
      RESEND_API_KEY: VALID_RESEND_API_KEY,
      EMAIL_FROM: VALID_EMAIL_FROM,
      UNSUBSCRIBE_SECRET: VALID_UNSUBSCRIBE_SECRET,
    });
  });

  it.each(["http://localhost:3000", "https://buzzscout.example"])(
    "accepts %s as BETTER_AUTH_URL",
    (value) => {
      expect(
        parseConfig({ ...validEnv(), BETTER_AUTH_URL: value }),
      ).toHaveProperty("BETTER_AUTH_URL", value);
    },
  );

  it("trims the auth and email settings", () => {
    const config = parseConfig({
      ...validEnv(),
      RESEND_API_KEY: `  ${VALID_RESEND_API_KEY}  `,
      EMAIL_FROM: `  ${VALID_EMAIL_FROM}  `,
    });

    expect(config).toMatchObject({
      RESEND_API_KEY: VALID_RESEND_API_KEY,
      EMAIL_FROM: VALID_EMAIL_FROM,
    });
  });

  it.each(REQUIRED_KEYS)("rejects a missing %s and names it", (key) => {
    const env = validEnv();
    delete env[key];

    const message = configErrorMessage(env);

    expect(message).toMatch(/^Invalid configuration/);
    expect(message).toContain(key);
  });

  it("does not let the environment override the fixed settings", () => {
    const config = parseConfig({
      ...validEnv(),
      BOARD_FRESHNESS_HOURS: "1",
      SEARCH_DEADLINE_SECONDS: "999",
      RATE_LIMIT_TIMEOUT_MS: "1",
      SEARCH_RATE_LIMIT_PER_MINUTE: "100000",
      SEARCH_RATE_LIMIT_PER_DAY: "100000",
      RUN_NOW_RATE_LIMIT_PER_HOUR: "100000",
      EMBEDDING_DAILY_JOB_LIMIT: "100000",
      EMBEDDING_BATCH_SIZE: "1",
      HYBRID_VECTOR_CANDIDATE_LIMIT: "1",
      HYBRID_TITLE_CANDIDATE_LIMIT: "1",
      ACTIVE_RULES_SCORING_VERSION: "rules-v2",
      HYBRID_WEIGHTS: "{}",
    });

    expect(config).toMatchObject({
      BOARD_FRESHNESS_HOURS: 24,
      SEARCH_DEADLINE_SECONDS: 12,
      RATE_LIMIT_TIMEOUT_MS: 1000,
      SEARCH_RATE_LIMIT_PER_MINUTE: 20,
      SEARCH_RATE_LIMIT_PER_DAY: 200,
      RUN_NOW_RATE_LIMIT_PER_HOUR: 10,
      EMBEDDING_DAILY_JOB_LIMIT: 2000,
      EMBEDDING_BATCH_SIZE: 50,
      HYBRID_VECTOR_CANDIDATE_LIMIT: 80,
      HYBRID_TITLE_CANDIDATE_LIMIT: 20,
      ACTIVE_RULES_SCORING_VERSION: "rules-v1.1",
      HYBRID_WEIGHTS: {
        rules: 0.6,
        searchSimilarity: 0.25,
        profileSimilarity: 0.15,
      },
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
    ["BETTER_AUTH_SECRET", "it is shorter than 32 characters", "a".repeat(31)],
    ["BETTER_AUTH_SECRET", "it is only whitespace", " ".repeat(32)],
    ["UNSUBSCRIBE_SECRET", "it is shorter than 32 characters", "a".repeat(31)],
    ["BETTER_AUTH_URL", "it is not a URL", "not-a-url"],
    ["BETTER_AUTH_URL", "it is empty", ""],
    ["BETTER_AUTH_URL", "it uses the ftp scheme", "ftp://buzzscout.example"],
    ["BETTER_AUTH_URL", "it uses the javascript scheme", "javascript:alert(1)"],
    ["GOOGLE_CLIENT_ID", "it is empty", ""],
    ["GOOGLE_CLIENT_ID", "it is only whitespace", "   "],
    ["GOOGLE_CLIENT_SECRET", "it is empty", ""],
    ["GOOGLE_CLIENT_SECRET", "it is only whitespace", "   "],
    ["RESEND_API_KEY", "it is empty", ""],
    ["RESEND_API_KEY", "it is only whitespace", "   "],
    ["EMAIL_FROM", "it is empty", ""],
    ["EMAIL_FROM", "it is only whitespace", "   "],
  ])("rejects %s when %s", (key, _reason, value) => {
    const message = configErrorMessage({ ...validEnv(), [key]: value });

    expect(message).toMatch(/^Invalid configuration/);
    expect(message).toContain(key);
  });

  it("keeps CV import off unless it is enabled", () => {
    expect(parseConfig(validEnv())).toHaveProperty("CV_IMPORT_ENABLED", false);
    expect(
      parseConfig({ ...validEnv(), CV_IMPORT_ENABLED: "false" }),
    ).toHaveProperty("CV_IMPORT_ENABLED", false);
    expect(
      parseConfig({ ...validEnv(), CV_IMPORT_ENABLED: "true" }),
    ).toHaveProperty("CV_IMPORT_ENABLED", true);
  });

  it.each(["TRUE", "1", "yes", ""])(
    "rejects a CV_IMPORT_ENABLED value of %j",
    (value) => {
      expect(
        configErrorMessage({ ...validEnv(), CV_IMPORT_ENABLED: value }),
      ).toContain("CV_IMPORT_ENABLED");
    },
  );

  it("keeps check-ins on unless they are turned off", () => {
    expect(parseConfig(validEnv())).toHaveProperty("CHECK_INS_ENABLED", true);
    expect(
      parseConfig({ ...validEnv(), CHECK_INS_ENABLED: "false" }),
    ).toHaveProperty("CHECK_INS_ENABLED", false);
  });

  it.each(["TRUE", "0", "off", ""])(
    "rejects a CHECK_INS_ENABLED value of %j",
    (value) => {
      expect(
        configErrorMessage({ ...validEnv(), CHECK_INS_ENABLED: value }),
      ).toContain("CHECK_INS_ENABLED");
    },
  );

  it("reads an optional CV Bedrock role and rejects one that is not a role ARN", () => {
    const roleArn =
      "arn:aws:iam::123456789012:role/buzzscout-production-web-cv-extraction";
    expect(
      parseConfig({ ...validEnv(), CV_BEDROCK_ROLE_ARN: roleArn }),
    ).toHaveProperty("CV_BEDROCK_ROLE_ARN", roleArn);
    expect(parseConfig(validEnv()).CV_BEDROCK_ROLE_ARN).toBeUndefined();
    expect(
      configErrorMessage({ ...validEnv(), CV_BEDROCK_ROLE_ARN: "not-an-arn" }),
    ).toContain("CV_BEDROCK_ROLE_ARN");
  });

  it("fixes the CV import rate limits so the environment cannot raise them", () => {
    expect(
      parseConfig({
        ...validEnv(),
        CV_IMPORT_RATE_LIMIT_PER_HOUR: "100000",
        CV_IMPORT_USER_RATE_LIMIT_PER_DAY: "100000",
      }),
    ).toMatchObject({
      CV_IMPORT_RATE_LIMIT_PER_HOUR: 5,
      CV_IMPORT_USER_RATE_LIMIT_PER_DAY: 20,
    });
  });

  it("reads the search run queue settings when both are set", () => {
    const config = parseConfig({
      ...validEnv(),
      SEARCH_RUN_QUEUE_URL: VALID_QUEUE_URL,
      SEARCH_RUN_DISPATCH_ROLE_ARN: VALID_DISPATCH_ROLE_ARN,
    });

    expect(config).toMatchObject({
      SEARCH_RUN_QUEUE_URL: VALID_QUEUE_URL,
      SEARCH_RUN_DISPATCH_ROLE_ARN: VALID_DISPATCH_ROLE_ARN,
    });
    expect(parseConfig(validEnv()).SEARCH_RUN_QUEUE_URL).toBeUndefined();
  });

  it.each([
    ["only the queue URL is set", { SEARCH_RUN_QUEUE_URL: VALID_QUEUE_URL }],
    [
      "only the role is set",
      { SEARCH_RUN_DISPATCH_ROLE_ARN: VALID_DISPATCH_ROLE_ARN },
    ],
    [
      "the queue URL is not an SQS endpoint",
      {
        SEARCH_RUN_QUEUE_URL: "https://example.com/123456789012/queue",
        SEARCH_RUN_DISPATCH_ROLE_ARN: VALID_DISPATCH_ROLE_ARN,
      },
    ],
    [
      "the role is not an IAM role ARN",
      {
        SEARCH_RUN_QUEUE_URL: VALID_QUEUE_URL,
        SEARCH_RUN_DISPATCH_ROLE_ARN: "arn:aws:sqs:eu-west-2:123456789012:q",
      },
    ],
  ])("rejects the search run queue settings when %s", (_reason, values) => {
    expect(configErrorMessage({ ...validEnv(), ...values })).toMatch(
      /SEARCH_RUN_(QUEUE_URL|DISPATCH_ROLE_ARN)/,
    );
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
      BETTER_AUTH_SECRET: SHORT_DISTINCTIVE_AUTH_SECRET,
      GOOGLE_CLIENT_SECRET: DISTINCTIVE_GOOGLE_CLIENT_SECRET,
      RESEND_API_KEY: DISTINCTIVE_RESEND_API_KEY,
      EMAIL_FROM: "",
    });

    expect(message).toContain("RATE_LIMIT_SECRET");
    expect(message).toContain("BETTER_AUTH_SECRET");
    expect(message).toContain("EMAIL_FROM");
    expect(message).not.toContain(SHORT_DISTINCTIVE_SECRET);
    expect(message).not.toContain(DISTINCTIVE_UPSTASH_TOKEN);
    expect(message).not.toContain(SHORT_DISTINCTIVE_AUTH_SECRET);
    expect(message).not.toContain(DISTINCTIVE_GOOGLE_CLIENT_SECRET);
    expect(message).not.toContain(DISTINCTIVE_RESEND_API_KEY);
  });
});
