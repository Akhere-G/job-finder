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

test("a keyboard user filters, sorts and pages the employer directory", async ({
  page,
}) => {
  await page.goto("/employers");

  await page.getByText("Filters", { exact: true }).focus();
  await page.keyboard.press("Enter");
  const form = page.getByRole("search", { name: "Filter employers" });
  await form.getByRole("checkbox", { name: "Remote roles" }).focus();
  await page.keyboard.press("Space");
  await form.getByRole("button", { name: "Apply filters" }).focus();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL((url) => url.searchParams.get("remote") === "1");
  await expect(page.getByRole("status")).toContainText("employers match");
  const row = page
    .getByRole("list", { name: "Employers" })
    .getByRole("listitem")
    .filter({ hasText: employerName });
  await expect(row).toContainText("open UK roles match");

  const sorts = page.getByRole("navigation", { name: "Sort employers" });
  await sorts.getByRole("link", { name: "Most remote roles" }).focus();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get("sort") === "remote" &&
      url.searchParams.get("remote") === "1",
  );
  await expect(
    sorts.getByRole("link", { name: "Most remote roles" }),
  ).toHaveAttribute("aria-current", "true");
  await expect(
    page
      .getByRole("search", { name: "Filter employers" })
      .getByRole("checkbox", {
        name: "Remote roles",
      }),
  ).toBeChecked();
  await expectAccessibleAt320(page);
});

test("an employer's name opens its page of open roles", async ({ page }) => {
  await page.goto("/employers");

  await page
    .getByRole("list", { name: "Employers" })
    .getByRole("link", { name: employerName })
    .click();

  await expect(page).toHaveURL((url) => url.pathname.startsWith("/employers/"));
  await expect(
    page.getByRole("heading", { level: 1, name: employerName }),
  ).toBeVisible();
  const roles = page.getByRole("list", {
    name: `Open roles at ${employerName}`,
  });
  await expect(roles.getByRole("link", { name: bestTitle })).toBeVisible();
  await expectAccessibleAt320(page);
});
