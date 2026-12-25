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
const resultsPath = `/jobs?${resultsQuery}`;
const pagingPath = `/jobs?${new URLSearchParams({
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
    results.getByText("Title matches Backend Engineer"),
  ).toBeVisible();
  await page.getByText("Your search", { exact: true }).click();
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
  await expect(page).toHaveURL(/\/jobs$/);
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
    ).toHaveAttribute("href", "/jobs");
  });
}

test("shows more results, sorts from the first page and keeps both through reload and back", async ({
  page,
}) => {
  await page.goto(pagingPath);
  const results = page.getByRole("list", { name: "Ranked jobs" });
  const cards = results.getByRole("heading", { level: 3 });
  const searchWait = { timeout: 15_000 };
  test.setTimeout(60_000);

  await expect(cards).toHaveCount(20, searchWait);
  await expect(
    page.getByText(`Top 20 of ${pagingJobCount} matches`),
  ).toBeVisible();
  await page.getByRole("link", { name: "Show more results" }).click();

  await expect(page).toHaveURL(/[?&]page=2/, searchWait);
  await expect(cards).toHaveCount(pagingJobCount, searchWait);
  await expect(page.locator("#result-20")).toBeFocused();
  await expect(page.getByText(`${pagingJobCount} matches`)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Show more results" }),
  ).toHaveCount(0);

  await page.getByRole("combobox", { name: "Sort by" }).selectOption("salary");
  await expect(page).toHaveURL(/[?&]sort=salary/, searchWait);
  await expect(page).not.toHaveURL(/[?&]page=/);
  await expect(cards).toHaveCount(20, searchWait);
  await expect(cards.first()).toHaveText(`${pagingTitle} ${pagingJobCount}`);

  await page.getByRole("link", { name: "Show more results" }).click();
  await expect(cards).toHaveCount(pagingJobCount, searchWait);
  await page.reload();
  await expect(page).toHaveURL(/sort=salary.*page=2|page=2.*sort=salary/);
  await expect(cards).toHaveCount(pagingJobCount, searchWait);
  await expect(cards.first()).toHaveText(`${pagingTitle} ${pagingJobCount}`);

  await page.goBack();
  await expect(page).not.toHaveURL(/[?&]page=/);
  await expect(cards).toHaveCount(20, searchWait);
  await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue(
    "salary",
  );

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

test("refines the results from the keyboard and keeps focus on the changed choice", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const searchWait = { timeout: 15_000 };
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(pagingPath);
  const refine = page.getByRole("form", { name: "Refine results" });
  const workMode = refine.getByLabel("Work mode");
  const status = page.locator("[data-results-status]");
  await expect(status).toHaveText(
    `Top 20 of ${pagingJobCount} matches`,
    searchWait,
  );

  await workMode.focus();
  await page.keyboard.press("i");

  await expect(page).toHaveURL(/workMode=in-office/, searchWait);
  await expect(page).not.toHaveURL(/[?&]page=/);
  await expect(status).toHaveText(
    "No roles meet all your criteria yet.",
    searchWait,
  );
  await expect(workMode).toBeFocused();
  await expect(workMode).toHaveValue("in-office");

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
});

test("refines the results without JavaScript through Update results", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${pagingPath}&sort=newest&page=2`);
  const refine = page.getByRole("form", { name: "Refine results" });

  await refine.getByLabel("Work mode").selectOption("in-office");
  await refine.getByRole("button", { name: "Update results" }).click();

  await expect(
    page.getByRole("heading", { name: "No roles meet all your criteria yet." }),
  ).toBeVisible();
  const query = new URL(page.url()).searchParams;
  expect(query.getAll("roles")).toEqual([pagingTitle]);
  expect(query.get("location")).toBe("london");
  expect(query.get("workMode")).toBe("in-office");
  expect(query.get("sort")).toBe("newest");
  expect(query.has("page")).toBe(false);
  await context.close();
});
