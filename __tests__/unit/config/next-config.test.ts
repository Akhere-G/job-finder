import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

function ignoredRequestPatterns(): RegExp[] {
  const logging = nextConfig.logging;
  if (!logging) return [];
  const incomingRequests = logging.incomingRequests;
  if (typeof incomingRequests !== "object") return [];
  return incomingRequests.ignore ?? [];
}

describe("request logging", () => {
  it.each([
    "/api/auth/verify-email?token=secret-token&callbackURL=%2F",
    "/api/auth/reset-password/secret-token?callbackURL=%2Freset-password",
  ])("does not log %s", (url) => {
    const ignored = ignoredRequestPatterns().some((pattern) =>
      pattern.test(url),
    );

    expect(ignored).toBe(true);
  });
});
