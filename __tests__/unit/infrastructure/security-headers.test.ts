import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";

function headerMap(
  headers: { key: string; value: string }[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const header of headers) map.set(header.key.toLowerCase(), header.value);
  return map;
}

describe("security headers", () => {
  it("sends the hardening headers on every path and hides the framework", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const everyPath = rules.find((rule) => rule.source === "/:path*");
    const headers = headerMap(everyPath?.headers ?? []);

    expect(nextConfig.poweredByHeader).toBe(false);
    expect(headers.get("strict-transport-security")).toBe(
      "max-age=63072000; includeSubDomains",
    );
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(headers.get("x-frame-options")).toBe("DENY");
    expect(headers.get("permissions-policy")).toBe(
      "camera=(), microphone=(), geolocation=(), payment=()",
    );
  });

  it("reports content policy violations without blocking anything yet", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const headers = headerMap(
      rules.find((rule) => rule.source === "/:path*")?.headers ?? [],
    );
    const policy = headers.get("content-security-policy-report-only") ?? "";

    expect(headers.has("content-security-policy")).toBe(false);
    for (const directive of [
      "default-src 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
    ]) {
      expect(policy).toContain(directive);
    }
  });
});
