import { describe, expect, it } from "vitest";
import {
  BOARD_FRESHNESS_HOURS,
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_DAILY_JOB_LIMIT,
} from "@/lib/config/parse-config";
import { parseWorkerConfig } from "@/lib/config/parse-worker-config";

const POOLED_NEON_URL =
  "postgresql://worker:pw@ep-quiet-lake-123456-pooler.eu-west-2.aws.neon.tech/buzzscout?sslmode=require";
const DIRECT_NEON_URL =
  "postgresql://worker:pw@ep-quiet-lake-123456.eu-west-2.aws.neon.tech/buzzscout?sslmode=require";
const LOCAL_URL = "postgresql://buzzscout:password@localhost:5433/buzzscout";
const DISTINCTIVE_PASSWORD = "pw-q8x2-distinctive-password";

describe("parseWorkerConfig", () => {
  it("needs only the database URL and adds the shared fixed settings", () => {
    const config = parseWorkerConfig({ DATABASE_URL: POOLED_NEON_URL });

    expect(config.DATABASE_URL).toBe(POOLED_NEON_URL);
    expect(config.BOARD_FRESHNESS_HOURS).toBe(BOARD_FRESHNESS_HOURS);
    expect(config.EMBEDDING_DAILY_JOB_LIMIT).toBe(EMBEDDING_DAILY_JOB_LIMIT);
    expect(config.EMBEDDING_BATCH_SIZE).toBe(EMBEDDING_BATCH_SIZE);
  });

  it("does not carry unrelated environment values into the result", () => {
    const config = parseWorkerConfig({
      DATABASE_URL: POOLED_NEON_URL,
      RESEND_API_KEY: "re_unrelated_key",
      BETTER_AUTH_SECRET: "unrelated-secret-0123456789abcdef",
    });

    expect(config).not.toHaveProperty("RESEND_API_KEY");
    expect(config).not.toHaveProperty("BETTER_AUTH_SECRET");
  });

  it("accepts a local database URL", () => {
    expect(parseWorkerConfig({ DATABASE_URL: LOCAL_URL }).DATABASE_URL).toBe(
      LOCAL_URL,
    );
  });

  it("rejects a direct Neon endpoint because workers must use the pooled connection string", () => {
    expect(() => parseWorkerConfig({ DATABASE_URL: DIRECT_NEON_URL })).toThrow(
      /pooled/i,
    );
  });

  it("rejects a missing database URL", () => {
    expect(() => parseWorkerConfig({})).toThrow(/DATABASE_URL/);
  });

  it("rejects a database URL that is not a Postgres URL without echoing its value", () => {
    const badValue = `mysql://worker:${DISTINCTIVE_PASSWORD}@example.test/db`;

    const failure = (() => {
      try {
        parseWorkerConfig({ DATABASE_URL: badValue });
        return undefined;
      } catch (error) {
        return error;
      }
    })();

    expect(failure).toBeInstanceOf(Error);
    const message = failure instanceof Error ? failure.message : "";
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain(DISTINCTIVE_PASSWORD);
  });
});
