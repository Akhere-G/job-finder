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

async function signUp(page: Page, baseURL: string | undefined) {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: {
      email: `saved-${randomUUID()}@example.com`,
      password,
      name: "",
    },
  });
  expect(response.ok()).toBe(true);
}

test("a signed-in person saves a result to the account, removes it and restores it", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 640 });
  await signUp(page, baseURL);
  await page.goto(`/jobs?${resultsQuery}`);

  const save = page.getByRole("button", {
    name: `Save ${bestTitle} at ${employerName}`,
  });
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await save.press("Enter");
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("status").filter({ hasText: `${bestTitle} saved.` }),
  ).toBeVisible();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), storageKey),
  ).toBeNull();

  await page.goto("/saved");
  const list = page.getByRole("list", { name: "Saved jobs" });
  const detail = list.getByRole("link", { name: bestTitle });
  await expect(detail).toBeVisible();
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  expect(accessibility.violations).toEqual([]);

  const remove = list.getByRole("button", {
    name: `Remove ${bestTitle} at ${employerName}`,
  });
  await remove.press("Enter");
  await expect(detail).toHaveCount(0);
  const undo = page.getByRole("button", {
    name: `Undo removing ${bestTitle} at ${employerName}`,
  });
  await expect(undo).toBeFocused();
  await undo.press("Enter");
  await expect(detail).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: `${bestTitle} restored.` }),
  ).toBeVisible();

  await page.reload();
  await expect(detail).toBeVisible();
  await remove.press("Enter");
  await expect(
    page.getByRole("status").filter({ hasText: `${bestTitle} removed.` }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText("No saved jobs yet.")).toBeVisible();
});

test("a signed-in person records an application status that is kept after reload", async ({
  page,
  baseURL,
}) => {
  await signUp(page, baseURL);
  await page.goto(`/jobs?${resultsQuery}`);

  const status = page.getByRole("combobox", {
    name: `Application status for ${bestTitle} at ${employerName}`,
  });
  await expect(status).toHaveValue("not_applied");
  await status.selectOption("applied");
  await expect(page.getByText("Status updated to Applied.")).toBeVisible();

  await page.reload();
  await expect(status).toHaveValue("applied");
});

test("a guest sees no application controls", async ({ page }) => {
  await page.goto(`/jobs?${resultsQuery}`);

  await expect(
    page.getByRole("button", { name: `Save ${bestTitle} at ${employerName}` }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: /Application status/ }),
  ).toHaveCount(0);
});
