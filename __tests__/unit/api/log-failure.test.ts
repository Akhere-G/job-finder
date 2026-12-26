import { afterEach, describe, expect, it, vi } from "vitest";
import { logApiFailure } from "@/lib/api/log-failure";

class WrappedQueryError extends Error {}

function loggedEntry(error: unknown): Record<string, unknown> {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  logApiFailure("DATABASE_UNAVAILABLE", "request-1", error);
  return JSON.parse(String(spy.mock.calls[0][0]));
}

describe("logApiFailure", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("records the Postgres error code of a wrapped query failure", () => {
    const error = new WrappedQueryError("Failed query: insert …", {
      cause: Object.assign(new Error("permission denied"), { code: "42501" }),
    });

    expect(loggedEntry(error)).toEqual({
      code: "DATABASE_UNAVAILABLE",
      requestId: "request-1",
      error: "WrappedQueryError",
      sqlState: "42501",
    });
  });

  it("leaves the error code out when there is none", () => {
    expect(loggedEntry(new Error("timeout"))).not.toHaveProperty("sqlState");
  });

  it("ignores a code that is not a SQLSTATE", () => {
    const error = Object.assign(new Error("connect"), { code: "ECONNREFUSED" });

    expect(loggedEntry(error)).not.toHaveProperty("sqlState");
  });
});
