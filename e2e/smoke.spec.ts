import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("home page smoke", () => {
  test("loads with a main landmark", async ({ page }) => {
    const response = await page.goto("/");

    expect(response?.ok()).toBe(true);
    await expect(page.getByRole("main")).toBeVisible();
  });

  test("has no WCAG 2.2 AA violations", async ({ page }) => {
    await page.goto("/");

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test("explains the search with static examples and starts it by keyboard", async ({
    browserName,
    page,
  }) => {
    const tab = () =>
      page.keyboard.press(
        browserName === "webkit" && process.platform === "darwin"
          ? "Alt+Tab"
          : "Tab",
      );
    await page.goto("/");

    const main = page.getByRole("main");
    await expect(
      main.getByRole("heading", {
        level: 1,
        name: "Spend less time searching. Find more worth pursuing.",
      }),
    ).toBeVisible();
    await expect(
      main.getByText(
        "Tell us what matters. We check UK tech employers' own job boards and explain why each role fits.",
      ),
    ).toBeVisible();

    const examples = main.getByRole("region", {
      name: "What a result looks like",
    });
    await expect(examples).toBeVisible();
    const rows = await examples.getByRole("listitem").all();
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const row of rows) {
      await expect(row.getByText("Example", { exact: true })).toBeVisible();
    }
    await expect(examples.getByRole("link")).toHaveCount(0);
    await expect(examples.getByRole("button")).toHaveCount(0);

    const cta = main.getByRole("link", { name: "Start a search" });
    await expect(main.locator('a[href="/search"]')).toHaveCount(1);
    await tab();
    await expect(
      page.getByRole("link", { name: "Skip to main content" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await tab();
    await expect(cta).toBeFocused();
    await expect(cta).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/search$/);
  });

  test.describe("touch navigation", () => {
    test.use({ hasTouch: true, viewport: { width: 320, height: 800 } });

    test("starts a search from the mobile landing page", async ({ page }) => {
      await page.goto("/");

      const main = page.getByRole("main");
      await expect(
        main.getByRole("region", { name: "What a result looks like" }),
      ).toBeVisible();
      await main.getByRole("link", { name: "Start a search" }).tap();

      await expect(page).toHaveURL(/\/search$/);
    });
  });

  test("shares a keyboard-accessible shell and fits a 320 px viewport", async ({
    browserName,
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    await expect(page).toHaveTitle(/BuzzScout/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(
      page.getByRole("banner").getByRole("link", { name: "BuzzScout" }),
    ).toBeVisible();
    await expect(
      page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }),
    ).toBeVisible();
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBe(320);

    const skip = page.getByRole("link", { name: "Skip to main content" });
    await page.keyboard.press(
      browserName === "webkit" && process.platform === "darwin"
        ? "Alt+Tab"
        : "Tab",
    );
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await expect(skip).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();

    const menu = page.getByRole("banner").getByRole("button", { name: "Menu" });
    const nav = page.getByRole("navigation", { name: "Main" });
    await menu.click();
    await nav.getByRole("link", { name: "New search" }).click();
    await expect(page).toHaveURL(/\/search$/);
    await menu.click();
    await expect(nav.getByRole("link", { name: "New search" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }),
    ).toBeVisible();

    await nav.getByRole("link", { name: "Saved", exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Saved jobs" }),
    ).toBeVisible();
    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Privacy" })
      .click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Privacy" }),
    ).toBeVisible();
  });
});

test("links to privacy directly from the search form", async ({ page }) => {
  await page.goto("/search");

  const link = page.locator("form").getByRole("link", { name: /privacy/i });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/privacy$/);
});

test("shows a readable privacy notice with no WCAG 2.2 AA violations at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/privacy");

  const notice = page.getByRole("main");
  await expect(
    notice.getByRole("heading", { level: 1, name: "Privacy" }),
  ).toBeVisible();
  for (const heading of [
    "Who we are",
    "What we use",
    "Who processes the information",
    "Your choices and rights",
  ]) {
    await expect(
      notice.getByRole("heading", { level: 2, name: heading }),
    ).toBeVisible();
  }
  await expect(notice).toContainText(/guest search/i);
  await expect(notice).toContainText(/saved jobs|jobs you save/i);
  await expect(notice).toContainText(/browser/i);
  await expect(
    notice.getByRole("link", { name: /Information Commissioner/i }),
  ).toHaveAttribute("href", /^https:\/\/ico\.org\.uk\//);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    320,
  );

  const results = await new AxeBuilder({ page })
    .withTags(WCAG_AA_TAGS)
    .analyze();
  expect(results.violations).toEqual([]);
});

test("the privacy notice has a CV import section that links can target", async ({
  page,
}) => {
  await page.goto("/privacy#cv-import");

  const entry = page.locator("#cv-import");
  await expect(entry).toBeVisible();
  await expect(entry).toContainText("CV import");
  await expect(entry).toContainText(/not store or log your CV/);
});
