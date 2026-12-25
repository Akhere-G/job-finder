import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const WIDTHS = [1280, 320];
const VIEWPORT_HEIGHT = 900;
const MINIMUM_TARGET_PX = 44;

async function openGallery(page: Page) {
  const response = await page.goto("/design-system");
  expect(response?.ok()).toBe(true);
  return page.getByRole("main");
}

test("the gallery is not indexed by search engines", async ({ page }) => {
  await openGallery(page);

  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
});

test("the gallery shows every primitive", async ({ page }) => {
  const main = await openGallery(page);

  for (const variant of ["primary", "secondary", "ghost", "quiet", "danger"]) {
    await expect(
      main.locator(`[data-variant="${variant}"]`).first(),
    ).toBeVisible();
  }
  await expect(main.locator("button:disabled").first()).toBeVisible();
  await expect(main.locator('[aria-disabled="true"]').first()).toBeVisible();

  await expect(main.getByRole("textbox").first()).toBeVisible();
  await expect(main.getByRole("combobox").first()).toBeVisible();
  await expect(main.locator("textarea").first()).toBeVisible();
  await expect(main.locator('[aria-invalid="true"]').first()).toBeVisible();
  await expect(main.locator("input:disabled").first()).toBeAttached();
  await expect(main.getByRole("checkbox").first()).toBeVisible();

  await expect(
    main.getByRole("button", { name: /^Remove / }).first(),
  ).toBeVisible();
  await expect(
    main.getByText("Example", { exact: true }).first(),
  ).toBeVisible();
  await expect(main.getByRole("listitem").first()).toBeVisible();
  await expect(main.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await expect(page.getByRole("status").first()).toBeAttached();
  await expect(
    page.getByRole("button", { name: "Undo" }).first(),
  ).toBeVisible();
  await expect(main.getByRole("button", { name: "Open dialog" })).toBeVisible();
});

test("every gallery Button is at least 44 px tall", async ({ page }) => {
  const main = await openGallery(page);

  const heights = await main
    .locator('[data-slot="button"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().height),
    );

  expect(heights.length).toBeGreaterThan(0);
  for (const height of heights) {
    expect(height).toBeGreaterThanOrEqual(MINIMUM_TARGET_PX);
  }
});

test("the decorative hills are hidden from assistive technology", async ({
  page,
}) => {
  await openGallery(page);

  const hidden = await page.locator("body > [aria-hidden='true']").count();
  expect(hidden).toBeGreaterThan(0);
});

for (const width of WIDTHS) {
  test(`the gallery has no WCAG 2.2 AA violations at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
    await openGallery(page);

    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();
    expect(results.violations).toEqual([]);
  });
}

test("the dialog opens and closes with the keyboard", async ({
  browserName,
  page,
}) => {
  const tab = (modifier = "") =>
    page.keyboard.press(
      `${modifier}${
        browserName === "webkit" && process.platform === "darwin"
          ? "Alt+Tab"
          : "Tab"
      }`,
    );
  const main = await openGallery(page);
  const opener = main.getByRole("button", { name: "Open dialog" });

  await opener.focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  const focusInside = () =>
    dialog.evaluate((element) => element.contains(document.activeElement));
  expect(await focusInside()).toBe(true);

  const axe = await new AxeBuilder({ page }).withTags(WCAG_AA_TAGS).analyze();
  expect(axe.violations).toEqual([]);

  for (let press = 0; press < 4; press += 1) {
    await tab();
    expect(await focusInside()).toBe(true);
  }
  await tab("Shift+");
  expect(await focusInside()).toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("the gallery shows the layout and state primitives", async ({ page }) => {
  const main = await openGallery(page);

  await expect(main.locator('[data-slot="page-card"]').first()).toBeVisible();
  await expect(main.getByRole("list", { name: "Sample jobs" })).toBeVisible();
  await expect(main.locator("summary", { hasText: "Today" })).toBeVisible();
  await expect(
    main.getByRole("button", { name: "More actions for Backend Engineer" }),
  ).toBeVisible();
  for (const mood of ["rest", "happy", "searching", "worried"]) {
    await expect(
      main.locator(`svg[data-mood="${mood}"]`).first(),
    ).toBeAttached();
  }
  await expect(
    main.getByRole("heading", { level: 3, name: "We couldn't load your jobs" }),
  ).toBeVisible();
  await expect(
    main.locator('[data-slot="skeleton-rows"][aria-busy="true"]'),
  ).toBeAttached();
});

test("the actions menu works with the keyboard", async ({ page }) => {
  const main = await openGallery(page);
  const trigger = main.getByRole("button", {
    name: "More actions for Backend Engineer",
  });

  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("menuitem", { name: "View job" })).toBeFocused();

  const axe = await new AxeBuilder({ page }).withTags(WCAG_AA_TAGS).analyze();
  expect(axe.violations).toEqual([]);

  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: /Apply on employer/ }),
  ).toBeFocused();
  await page.keyboard.press("End");
  await expect(
    menu.getByRole("menuitem", { name: "Not for me" }),
  ).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  await expect(main.getByText("Marked as not for you.")).toBeVisible();
});

test("the actions menu fits a 320 px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: VIEWPORT_HEIGHT });
  const main = await openGallery(page);

  await main
    .getByRole("button", { name: "More actions for Backend Engineer" })
    .click();
  await expect(page.getByRole("menu")).toBeVisible();

  expect(
    await page.locator("html").evaluate((html) => html.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("an accordion opens and closes with the keyboard", async ({ page }) => {
  const main = await openGallery(page);
  const today = main.locator("details", {
    has: page.locator("summary", { hasText: "Today" }),
  });

  await expect(today).toHaveAttribute("open", "");
  await today.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(today).not.toHaveAttribute("open");
  await page.keyboard.press("Space");
  await expect(today).toHaveAttribute("open", "");
});

test("skeleton rows stop shimmering under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openGallery(page);

  const animation = await page
    .locator(".skeleton-shimmer")
    .first()
    .evaluate((element) => getComputedStyle(element).animationName);
  expect(animation).toBe("none");
});
