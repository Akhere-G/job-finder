import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { profiles, relations, users } from "../db/schema";
import { bestTitle } from "./seed-database";

const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;
const searchPath = /\/searches\/[0-9a-f-]{36}$/;
const criteriaQuery = new URLSearchParams({
  roles: bestTitle,
  location: "london",
  workMode: "hybrid",
});

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
});

async function createVerifiedAccount(page: Page, baseURL: string | undefined) {
  const email = `digests-${randomUUID()}@example.com`;
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: { email, password, name: "" },
  });
  expect(response.ok()).toBe(true);
  const body: { user: { id: string } } = await response.json();
  const db = drizzle(process.env.E2E_DATABASE_URL ?? "", { relations });
  await db.insert(profiles).values({ userId: body.user.id });
  await db
    .update(users)
    .set({ emailVerified: true })
    .where(eq(users.id, body.user.id));
  await db.$client.end();
}

async function createSearch(page: Page) {
  await page.goto(`/searches/new?${criteriaQuery}`);
  await page.getByRole("button", { name: "Create search" }).click();
  await expect(page).toHaveURL(searchPath);
}

async function expectAccessible(page: Page) {
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  expect(accessibility.violations).toEqual([]);
}

test("a verified person turns digests on and a search's alerts on and off", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  await createVerifiedAccount(page, baseURL);

  await page.goto("/settings");
  const digests = page.getByRole("checkbox", { name: "Email digests" });
  await expect(digests).not.toBeChecked();
  await digests.click();
  await expect(page.getByText("Email digests are on.")).toBeVisible();
  await expect(digests).toBeChecked();
  await expectAccessible(page);

  await createSearch(page);
  const alerts = page.getByRole("checkbox", { name: "Email me new matches" });
  await expect(alerts).not.toBeChecked();
  await alerts.click();
  await expect(
    page.getByText("Email alerts are on for this search."),
  ).toBeVisible();
  await page.reload();
  await expect(alerts).toBeChecked();
  await alerts.click();
  await expect(
    page.getByText("Email alerts are off for this search."),
  ).toBeVisible();
  await expect(alerts).not.toBeChecked();
  await expectAccessible(page);
});

test("opening a match in Signals removes its New label", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  await createVerifiedAccount(page, baseURL);
  await createSearch(page);

  await page.goto("/signals");
  const match = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: bestTitle, exact: true }),
  });
  await expect(match.getByText("New", { exact: true })).toBeVisible();
  await expectAccessible(page);

  await match.getByRole("link", { name: bestTitle, exact: true }).click();
  await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}$/);
  await page.goto("/signals");
  await expect(match.getByText("New", { exact: true })).toHaveCount(0);

  await page.goto("/notifications");
  await expect(page.getByText("No digests yet.")).toBeVisible();
  await expectAccessible(page);
});
