import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { bestTitle, employerName } from "./seed-database";

const noMatchQuery = new URLSearchParams({
  roles: bestTitle,
  location: "london",
  workMode: "remote",
});

test.beforeEach(async ({ page }) => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
  await page.setViewportSize({ width: 320, height: 640 });
});

async function expectAccessibleAt320(page: Page) {
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    320,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
}

test("an empty search names the coverage and links to the employer directory", async ({
  page,
}) => {
  await page.goto(`/search?${noMatchQuery}`);

  const empty = page.locator("[data-slot=state-block]");
  await expect(empty).toContainText("No roles meet all your criteria yet.");
  await expect(empty).toContainText("BuzzScout searches");
  await empty.getByRole("link", { name: /UK tech employer/ }).click();

  await expect(page).toHaveURL((url) => url.pathname === "/employers");
  await expect(
    page.getByRole("heading", { level: 1, name: "Employers we cover" }),
  ).toBeVisible();
  const row = page
    .getByRole("list", { name: "Employers" })
    .getByRole("listitem")
    .filter({ hasText: employerName });
  await expect(row).toContainText("4 open UK roles");
  await expect(row.locator("time[datetime]")).toHaveCount(1);
  await expectAccessibleAt320(page);
});
