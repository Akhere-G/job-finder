import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { profiles, relations, users } from "../db/schema";

const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;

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

async function expectAccessible(page: Page) {
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  expect(accessibility.violations).toEqual([]);
}

test("a verified person turns email digests on in Settings", async ({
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
});

test("the account menu says there are no notifications yet", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  await createVerifiedAccount(page, baseURL);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(page.getByText("No notifications yet.")).toBeVisible();
  await expectAccessible(page);

  await page.keyboard.press("Escape");
  await expect(page.getByText("No notifications yet.")).toHaveCount(0);
});
