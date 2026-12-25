import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const MOBILE_WIDTH = 320;
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test("the employer directory shows its error state with one retry when the catalogue is unavailable", async ({
  page,
}) => {
  test.skip(
    Boolean(process.env.E2E_DATABASE_URL),
    "Needs the catalogue to be unreachable.",
  );
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  await page.goto("/employers");

  const alert = page.getByRole("alert").filter({
    hasText: "We couldn't load the employer list",
  });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("link", { name: "Try again" })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
});
