import { describe, expect, it } from "vitest";
import { assertTestDatabaseUrl } from "../integration/db/test-database-url";

const TEST_URL = "postgresql://user:password@localhost:5433/job_finder_test";
const DEVELOPMENT_URL = "postgresql://user:password@localhost:5433/job_finder";

describe("assertTestDatabaseUrl", () => {
  it("refuses a missing URL", () => {
    expect(() => assertTestDatabaseUrl(undefined)).toThrow(
      "TEST_DATABASE_URL is not set.",
    );
  });

  it("refuses a database whose name does not end in _test", () => {
    expect(() => assertTestDatabaseUrl(DEVELOPMENT_URL)).toThrow(
      "TEST_DATABASE_URL must point at a database ending in _test.",
    );
  });

  it("accepts a database whose name ends in _test", () => {
    expect(assertTestDatabaseUrl(TEST_URL)).toBe(TEST_URL);
  });
});
