import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;
const draftKey = "buzzscout:onboarding:v1";

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
});

test("a person deletes their account and can no longer sign in", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  const email = `delete-${randomUUID()}@example.com`;
  const created = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: { email, password, name: "" },
  });
  expect(created.ok()).toBe(true);

  await page.goto("/settings");
  await page.evaluate((key) => localStorage.setItem(key, "{}"), draftKey);
  await page.getByRole("button", { name: "Delete account" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Delete your account?" });
  await expect(dialog).toBeVisible();
  const accessibility = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  expect(accessibility.violations).toEqual([]);

  await dialog.getByLabel("Password").fill("not-the-password");
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(
    dialog.getByText("That password isn’t right. Try again."),
  ).toBeVisible();

  await dialog.getByLabel("Password").fill(password);
  await dialog.getByRole("button", { name: "Delete my account" }).click();

  await expect(page).toHaveURL(/\/account-deleted$/);
  await expect(
    page.getByRole("heading", { name: "Your account has been deleted." }),
  ).toBeVisible();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), draftKey),
  ).toBeNull();
  await expect(
    page.getByRole("main").getByRole("link", { name: "Sign in" }),
  ).toBeVisible();

  const signedIn = await page.request.post("/api/auth/sign-in/email", {
    headers: { origin: baseURL ?? "" },
    data: { email, password },
  });
  expect(signedIn.ok()).toBe(false);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("the confirmation page has no accessibility violations", async ({
  page,
}) => {
  await page.goto("/account-deleted");

  await expect(
    page.getByRole("heading", { name: "Your account has been deleted." }),
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  expect(accessibility.violations).toEqual([]);
});
