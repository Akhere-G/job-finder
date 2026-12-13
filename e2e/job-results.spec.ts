import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { bestTitle, employerName, postingUrl } from "./seed-database";

test("shows a ranked shortlist from PostgreSQL and keeps the scroll position after viewing a posting", async ({
  context,
  page,
}) => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
  await context.route(`${postingUrl}*`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<h1>Employer job posting</h1>",
    }),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/search");
  await page.getByRole("textbox", { name: "Roles" }).fill(bestTitle);
  await page.getByLabel("Location").selectOption("london");
  await page.getByLabel("Work mode").selectOption("hybrid");
  await page.getByRole("button", { name: "Show jobs" }).click();

  await expect(page).toHaveURL(/\/jobs\?/);
  const results = page.getByRole("list", { name: "Ranked jobs" });
  await expect(results.getByRole("heading").first()).toHaveText(bestTitle);
  await expect(results.getByText(employerName, { exact: true })).toHaveCount(4);
  await expect(results.getByText("£52,000–£65,000 per year")).toHaveCount(4);
  await expect(
    results.getByText("Title matches Backend Engineer"),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit search" })).toHaveAttribute(
    "href",
    /\/search\?roles=Backend\+Engineer/,
  );
  expect(await results.locator("time[datetime]").count()).toBe(8);
  expect(await results.innerText()).not.toContain("%");
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    320,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);

  const apply = results
    .getByRole("link", { name: /Apply on the employer's site/ })
    .last();
  await apply.scrollIntoViewIfNeeded();
  const scrollPosition = await page.evaluate(() => window.scrollY);
  expect(scrollPosition).toBeGreaterThan(0);
  const [posting] = await Promise.all([
    page.waitForEvent("popup"),
    apply.click(),
  ]);
  await expect(
    posting.getByRole("heading", { name: "Employer job posting" }),
  ).toBeVisible();
  await posting.close();
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBe(scrollPosition);
});
