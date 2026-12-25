import { chromium, expect } from "@playwright/test";

const [baseUrl] = process.argv.slice(2);
if (!baseUrl) {
  throw new Error("Usage: node scripts/smoke-deploy.mjs <service-url>");
}

const origin = new URL(baseUrl).origin;
const timeout = 30_000;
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
    page.getByRole("heading", { name: "Find your next role" }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Role 1", exact: true })
    .fill("Backend Engineer");
  await page.getByRole("button", { name: "Show jobs" }).click();

  await check(page).toHaveURL(/\/jobs\?roles=Backend\+Engineer/);
  await check(
    page.getByRole("heading", { name: "Results for Backend Engineer" }),
  ).toBeVisible();
  await check(
    page.getByRole("status").getByText(/^(Top \d+ of )?\d+ match(es)?$/),
  ).toBeVisible();
  console.log("Passed landing, partial prefetch, and database-backed search.");
} finally {
  await browser.close();
}
