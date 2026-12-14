import { expect, test } from "@playwright/test";

const criteria = new URLSearchParams({ roles: "Backend Engineer" });
const resultsPath = `/jobs?${criteria}`;
const limitedIp = "203.0.113.21";
const otherIp = "203.0.113.22";

test("returns an accessible uncached 429 with a retry time for a limited search", async ({
  request,
}) => {
  const blocked = await request.get(resultsPath, {
    headers: { "x-forwarded-for": limitedIp },
  });

  expect(blocked.status()).toBe(429);
  expect(Number(blocked.headers()["retry-after"])).toBeGreaterThan(0);
  expect(blocked.headers()["cache-control"]).toContain("no-store");

  const html = await blocked.text();
  expect(html).toMatch(
    /<[^>]+role="status"[^>]*>[^<]*reached the search limit\. Try again in \d+/,
  );
  expect(html).toMatch(
    /<a\b[^>]*href="\/search\?roles=Backend\+Engineer[^"]*"[^>]*>Edit search<\/a>/,
  );

  const allowed = await request.get(resultsPath, {
    headers: { "x-forwarded-for": otherIp },
  });
  expect(allowed.status()).toBe(200);
  expect(allowed.headers()["retry-after"]).toBeUndefined();
});
