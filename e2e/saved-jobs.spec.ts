import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { bestTitle, employerName } from "./seed-database";

const storageKey = "buzzscout:saved-jobs:v1";
const resultsQuery = new URLSearchParams({
  roles: bestTitle,
  location: "london",
  workMode: "hybrid",
});

test("saves a result, keeps it after reload and lets the user remove and restore it", async ({
  page,
}) => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`/search?${resultsQuery}`);

  const saveName = `Save ${bestTitle} at ${employerName}`;
  const save = page.getByRole("button", { name: saveName });
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await expect(save).toBeEnabled();
  await save.press("Enter");
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("status").filter({ hasText: `${bestTitle} saved.` }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: `Undo saving ${bestTitle} at ${employerName}`,
    })
    .press("Enter");
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await expect(save).toBeFocused();
  await save.press("Enter");

  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("link", { name: "Saved", exact: true }).click();
  const list = page.getByRole("list", { name: "Saved jobs" });
  const detail = list.getByRole("link", { name: bestTitle });
  await expect(detail).toBeVisible();
  await page.reload();
  await expect(detail).toBeVisible();
  await expect(list.getByText(employerName)).toBeVisible();
  await expect(list.locator("time[datetime]")).toHaveCount(1);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    320,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);

  await detail.click();
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await page.goBack();
  const remove = list.getByRole("button", {
    name: `Remove ${bestTitle} at ${employerName}`,
  });
  await remove.press("Enter");
  await expect(detail).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: `${bestTitle} removed.` }),
  ).toBeVisible();
  const undo = page.getByRole("button", {
    name: `Undo removing ${bestTitle} at ${employerName}`,
  });
  await expect(undo).toBeFocused();
  await undo.press("Enter");
  await expect(detail).toBeVisible();
  await expect(remove).toBeFocused();
  await remove.press("Enter");
  await page.reload();
  await expect(page.getByText("No saved jobs yet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Search jobs" })).toHaveAttribute(
    "href",
    "/search",
  );
});

test("shows the empty state when saved data is corrupt", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, "{"), storageKey);

  await page.goto("/saved");

  await expect(page.getByText("No saved jobs yet.")).toBeVisible();
});

test("explains when browser storage is blocked", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage blocked", "SecurityError");
      },
    });
  });

  await page.goto("/saved");

  await expect(page.getByRole("heading", { name: "Saved jobs" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(
    "Saved jobs are unavailable because browser storage is blocked.",
  );
});
