import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const CV_FIXTURE = "__tests__/fixtures/cv/text-cv.pdf";
const MOBILE_WIDTH = 320;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function readCvByKeyboard(page: Page) {
  const disclosure = page.getByText("Fill from your CV");
  await disclosure.focus();
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("link", { name: "How we handle your CV" }),
  ).toHaveAttribute("href", "/privacy#cv-import");
  await page.getByLabel("Your CV (PDF or .docx)").setInputFiles(CV_FIXTURE);
  await page.getByLabel(/I understand an AI service reads my CV/).focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Read my CV" }).focus();
  await page.keyboard.press("Enter");

  const heading = page.getByRole("heading", { name: "Check what we found" });
  await expect(heading).toBeFocused();
}

test("fills the search from a CV by keyboard, then searches only when asked", async ({
  page,
}) => {
  await page.goto("/search");
  await readCvByKeyboard(page);

  const review = page.getByRole("form", { name: "Check what we found" });
  await review.getByRole("button", { name: "Remove role 2" }).focus();
  await page.keyboard.press("Enter");
  await review.getByRole("button", { name: "Apply to search" }).focus();
  await page.keyboard.press("Enter");

  const search = page.getByRole("form", { name: "Search criteria" });
  await expect(search.getByLabel("Role 1", { exact: true })).toBeFocused();
  await expect(search.getByLabel("Role 1", { exact: true })).toHaveValue(
    "Backend Engineer",
  );
  await expect(search.getByLabel("Location")).toHaveValue("manchester");
  await expect(page).toHaveURL(/\/search$/);

  await search.getByRole("button", { name: "Show jobs" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/jobs\?.*roles=Backend\+Engineer/);
});

test("the CV review has no WCAG AA violations or horizontal overflow at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  await page.goto("/search");
  await readCvByKeyboard(page);

  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations).toEqual([]);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
});

test("onboarding step 1 can be filled from a CV", async ({ page }) => {
  await page.goto("/onboarding");
  await readCvByKeyboard(page);
  await page
    .getByRole("form", { name: "Check what we found" })
    .getByRole("button", { name: "Apply to search" })
    .click();

  await expect(page.getByLabel("Role 1", { exact: true })).toHaveValue(
    "Backend Engineer",
  );
});
