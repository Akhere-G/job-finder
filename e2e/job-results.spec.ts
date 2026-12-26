import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  bestTitle,
  closedJobId,
  employerName,
  jobDescription,
  pagingJobCount,
  pagingTitle,
  postingUrl,
} from "./seed-database";

const resultsQuery = new URLSearchParams({
  roles: bestTitle,
  location: "london",
  workMode: "hybrid",
});
const resultsPath = `/search?${resultsQuery}`;
const pagingPath = `/search?${new URLSearchParams({
  roles: pagingTitle,
  location: "london",
  workMode: "remote",
})}`;

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
});

test("shows a ranked shortlist from PostgreSQL and keeps the scroll position after viewing a posting", async ({
  context,
  page,
}) => {
  await context.route(`${postingUrl}*`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<h1>Employer job posting</h1>",
    }),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(resultsPath);

  const results = page.getByRole("list", { name: "Ranked jobs" });
  await expect(results.getByRole("heading").first()).toHaveText(bestTitle);
  await expect(results.getByText(employerName, { exact: true })).toHaveCount(4);
  await expect(results.getByText("£52,000–£65,000 per year")).toHaveCount(4);
  await expect(
    page
      .getByRole("form", { name: "Search criteria" })
      .getByRole("button", { name: `Remove ${bestTitle}` }),
  ).toBeVisible();
  expect(await results.innerText()).not.toContain("%");
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    320,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);

  const viewJob = results.getByRole("link", {
    name: "QA Engineer",
    exact: true,
  });
  await viewJob.scrollIntoViewIfNeeded();
  const scrollPosition = await page.evaluate(() => window.scrollY);
  const resultsUrl = page.url();
  expect(scrollPosition).toBeGreaterThan(0);
  await viewJob.focus();
  await viewJob.press("Enter");

  await expect(page).toHaveURL(/\/jobs\/[\da-f-]{36}\?/);
  await expect(
    page.getByRole("heading", { level: 1, name: "QA Engineer" }),
  ).toBeVisible();
  const about = page.getByRole("region", { name: "About this listing" });
  await expect(about.getByText(/Ashby board/)).toBeVisible();
  await expect(about.locator("time[datetime]")).toHaveCount(2);
  await about.getByText("Full job description").click();
  await expect(page.getByText(jobDescription)).toBeVisible();

  const apply = page.getByRole("link", {
    name: /Apply on .*opens in a new tab/,
  });
  await expect(apply).toHaveAttribute("target", "_blank");
  await expect(apply).toHaveAttribute("rel", "noopener noreferrer");
  const [posting] = await Promise.all([
    page.waitForEvent("popup"),
    apply.click(),
  ]);
  await expect(
    posting.getByRole("heading", { name: "Employer job posting" }),
  ).toBeVisible();
  await posting.close();
  await page.goBack();
  await expect(page).toHaveURL(resultsUrl);
  await expect(results.getByRole("heading").first()).toHaveText(bestTitle);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBe(scrollPosition);
});

test("job details have no WCAG AA violations or horizontal overflow at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(resultsPath);
  const detailPath = await page
    .getByRole("link", { name: "QA Engineer", exact: true })
    .getAttribute("href");
  if (!detailPath) throw new Error("The QA Engineer result has no detail URL.");
  await page.goto(detailPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "QA Engineer" }),
  ).toBeVisible();

  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    320,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
});

test("opens a closed role directly and offers a way back to results", async ({
  page,
}) => {
  await page.goto(`/jobs/${closedJobId}`);

  await expect(
    page.getByRole("heading", { level: 1, name: "Closed Engineer role" }),
  ).toBeVisible();
  await expect(page.getByText("Role closed", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Apply on/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to results" }).click();
  await expect(page).toHaveURL(/\/search$/);
});

for (const jobId of ["not-a-uuid", "00000000-0000-4000-8000-000000000099"]) {
  test(`shows the job not-found page for ${jobId}`, async ({ page }) => {
    await page.goto(`/jobs/${jobId}`);

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "We can't find that job.",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to results" }),
    ).toHaveAttribute("href", "/search");
  });
}

test("pages and sorts from the keyboard and keeps both through reload and back", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const searchWait = { timeout: 15_000 };
  await page.goto(pagingPath);
  const results = page.getByRole("list", { name: "Ranked jobs" });
  const cards = results.getByRole("heading", { level: 3 });
  const status = page.locator("[data-results-status]");
  const remaining = pagingJobCount - 20;

  await expect(cards).toHaveCount(20, searchWait);
  await expect(status).toHaveText(`${pagingJobCount} jobs, page 1 of 2`);
  const pages = page.getByRole("navigation", { name: "Result pages" });
  await expect(pages.getByText("Page 1 of 2")).toBeVisible();
  await pages.getByRole("link", { name: "Next page" }).focus();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/[?&]page=2/, searchWait);
  await expect(cards).toHaveCount(remaining, searchWait);
  await expect(page.locator("#search-results-heading")).toBeFocused();
  await expect(status).toHaveText(`${pagingJobCount} jobs, page 2 of 2`);

  const highestPay = page
    .getByRole("group", { name: "Sort results" })
    .getByRole("button", { name: "Highest pay" });
  await highestPay.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/[?&]sort=salary/, searchWait);
  await expect(page).not.toHaveURL(/[?&]page=/);
  await expect(highestPay).toHaveAttribute("aria-pressed", "true");
  await expect(highestPay).toBeFocused();
  await expect(cards).toHaveCount(20, searchWait);
  await expect(cards.first()).toHaveText(`${pagingTitle} ${pagingJobCount}`);

  await page.reload();
  await expect(cards.first()).toHaveText(
    `${pagingTitle} ${pagingJobCount}`,
    searchWait,
  );
  await page.goBack();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(cards).toHaveCount(remaining, searchWait);

  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBe(width);
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);
  }
});
