import { chromium, expect } from "@playwright/test";

const [baseUrl] = process.argv.slice(2);
if (!baseUrl) {
  throw new Error("Usage: node scripts/smoke-deploy.mjs <service-url>");
}

const origin = new URL(baseUrl).origin;
const timeout = 30_000;
const UNAUTHENTICATED = 401;

function authorisationHeaders() {
  const token = process.env.SMOKE_ID_TOKEN;
  return token ? { authorization: `Bearer ${token}` } : {};
}
const browser = await chromium.launch();

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(timeout);
  const check = expect.configure({ timeout });

  if (process.env.SMOKE_ID_TOKEN) {
    await page.route(
      (url) => url.origin === origin,
      (route) =>
        route.continue({
          headers: {
            ...route.request().headers(),
            authorization: `Bearer ${process.env.SMOKE_ID_TOKEN}`,
          },
        }),
    );
  }

  const searchShell = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.origin === origin &&
      url.pathname === "/search" &&
      response.request().headers()["next-router-prefetch"] === "1" &&
      response.request().headers()["next-router-segment-prefetch"] === "/_tree"
    );
  });

  const [, shell] = await Promise.all([page.goto(origin), searchShell]);
  check(shell.ok()).toBe(true);
  check(shell.headers()["content-type"]).toContain("text/x-component");
  await check(
    page.getByRole("heading", { name: /^Spend less time searching\./ }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Start a search" }).click();
  await check(
    page.getByRole("heading", { level: 1, name: "Search" }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Roles you're looking for" })
    .fill("Backend Engineer");
  await page.getByRole("button", { name: "Search", exact: true }).click();

  await check(page).toHaveURL(/\/search\?.*roles=Backend\+Engineer/);
  await check(page.locator("[data-results-status]")).toHaveText(
    /^\d+ jobs?, page \d+ of \d+$/,
  );
  await check(
    page.getByRole("heading", { level: 2, name: "Results" }),
  ).toBeAttached();

  const jobs = await page.goto(`${origin}/jobs`);
  check(jobs?.ok()).toBe(true);
  await check(page).toHaveURL(/\/search(\?|$)/);

  const checkIns = await page.request.get(`${origin}/api/check-ins`, {
    headers: authorisationHeaders(),
  });
  check(checkIns.status()).toBe(UNAUTHENTICATED);
  check(checkIns.headers()["cache-control"]).toBe("no-store");
  check((await checkIns.json()).error.code).toBe("UNAUTHENTICATED");

  console.log(
    "Passed landing, partial prefetch, database-backed search, the guest Jobs redirect and the check-ins endpoint.",
  );
} finally {
  await browser.close();
}
