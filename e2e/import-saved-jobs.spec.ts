import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { bestTitle, employerName } from "./seed-database";

const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;
const storageKey = "buzzscout:saved-jobs:v1";
const resultsQuery = new URLSearchParams({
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

async function saveAsGuest(page: Page) {
  await page.goto(`/search?${resultsQuery}`);
  const save = page.getByRole("button", {
    name: `Save ${bestTitle} at ${employerName}`,
  });
  await save.press("Enter");
  await expect(save).toHaveAttribute("aria-pressed", "true");
  expect(
    await page.evaluate((key) => localStorage.getItem(key), storageKey),
  ).not.toBeNull();
}

async function signUp(page: Page, baseURL: string | undefined) {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: {
      email: `import-${randomUUID()}@example.com`,
      password,
      name: "",
    },
  });
  expect(response.ok()).toBe(true);
}

test("a guest's saved jobs are imported after sign-up once they confirm", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 700 });
  await saveAsGuest(page);
  await signUp(page, baseURL);

  await page.goto("/search");
  const dialog = page.getByRole("dialog", { name: "Import your saved jobs" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText(`${bestTitle} at ${employerName}`),
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  expect(accessibility.violations).toEqual([]);

  const applicationsBefore = await page.request.get("/api/applications");
  expect((await applicationsBefore.json()).data.applications).toEqual([]);

  await dialog.getByRole("button", { name: "Import" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: "Imported 1 saved job." }),
  ).toBeVisible();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), storageKey),
  ).toBeNull();

  await page.goto("/saved");
  await expect(
    page
      .getByRole("list", { name: "Saved jobs" })
      .getByRole("link", { name: bestTitle }),
  ).toBeVisible();
});

test("Not now keeps the saves and the import is offered again from Saved", async ({
  page,
  baseURL,
}) => {
  await saveAsGuest(page);
  await signUp(page, baseURL);

  await page.goto("/search");
  const dialog = page.getByRole("dialog", { name: "Import your saved jobs" });
  await dialog.getByRole("button", { name: "Not now" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), storageKey),
  ).not.toBeNull();

  await page.goto("/saved");
  await expect(page.getByText("No saved jobs yet.")).toBeVisible();
  await page.getByRole("button", { name: "Import saved jobs" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Import" }).click();
  await expect(
    page
      .getByRole("list", { name: "Saved jobs" })
      .getByRole("link", { name: bestTitle }),
  ).toBeVisible();
});
