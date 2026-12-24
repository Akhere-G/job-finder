import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const WIDTHS = [1280, 390, 320];
const NARROW_WIDTHS = [390, 320];
const HEIGHT = 800;
const MIN_TARGET = 44;
const MAX_TABS = 20;
const GUEST_HEADER_LINKS = ["New search", "Saved", "Sign in", "Get started"];

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(WCAG_AA_TAGS)
    .analyze();
  expect(results.violations).toEqual([]);
}

async function expectNoHorizontalOverflow(page: Page, width: number) {
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    width,
  );
}

async function focusedHeaderControls(page: Page, browserName: string) {
  const tabKey =
    browserName === "webkit" && process.platform === "darwin"
      ? "Alt+Tab"
      : "Tab";
  const names: string[] = [];
  for (let press = 0; press < MAX_TABS; press += 1) {
    await page.keyboard.press(tabKey);
    const name = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active?.closest("header")) return null;
      return (
        active.getAttribute("aria-label") ?? active.textContent?.trim() ?? ""
      );
    });
    if (name !== null) names.push(name);
  }
  return names;
}

for (const width of WIDTHS) {
  for (const path of ["/", "/jobs"]) {
    test(`a guest on ${path} at ${width} px gets an accessible shell that fits`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: HEIGHT });
      await page.goto(path);

      const banner = page.getByRole("banner");
      await expect(
        banner.getByRole("link", { name: "BuzzScout" }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("contentinfo")
          .getByRole("navigation", { name: "Footer" })
          .getByRole("link", { name: "Employers we cover" }),
      ).toBeVisible();
      await expectNoHorizontalOverflow(page, width);
      await expectNoAxeViolations(page);
    });
  }
}

test("a guest at 1280 px sees the navigation and sign-in links without a Menu button", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: HEIGHT });
  await page.goto("/");

  const banner = page.getByRole("banner");
  const nav = banner.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "New search" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Saved" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(banner.getByRole("link", { name: "Get started" })).toBeVisible();
  await expect(banner.getByRole("button", { name: "Menu" })).toBeHidden();
});

for (const width of NARROW_WIDTHS) {
  test(`a guest at ${width} px opens the navigation from the Menu button and reaches every link by keyboard`, async ({
    browserName,
    page,
  }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await page.goto("/jobs");

    const banner = page.getByRole("banner");
    const menu = banner.getByRole("button", { name: "Menu" });
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(banner.getByRole("link", { name: "New search" })).toBeHidden();
    expect(await focusedHeaderControls(page, browserName)).not.toContain(
      "New search",
    );

    await menu.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toHaveAttribute("aria-expanded", "true");

    const nav = banner.getByRole("navigation", { name: "Main" });
    for (const name of GUEST_HEADER_LINKS) {
      const link = nav.getByRole("link", { name, exact: true });
      await expect(link).toBeVisible();
      const box = await link.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
      expect(box?.height).toBeGreaterThanOrEqual(MIN_TARGET);
    }
    await expect(nav.getByRole("link", { name: "New search" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expectNoHorizontalOverflow(page, width);
    await expectNoAxeViolations(page);

    await banner.getByRole("link", { name: "BuzzScout" }).focus();
    const reached = await focusedHeaderControls(page, browserName);
    for (const name of GUEST_HEADER_LINKS) {
      expect(reached).toContain(name);
    }

    await nav.getByRole("link", { name: "Saved", exact: true }).click();
    await expect(page).toHaveURL(/\/saved$/);
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  });
}

for (const width of WIDTHS) {
  test(`onboarding at ${width} px shows only the brand and Exit setup`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await page.goto("/onboarding");

    const banner = page.getByRole("banner");
    await expect(banner.getByRole("link", { name: "BuzzScout" })).toBeVisible();
    const exit = banner.getByRole("link", { name: "Exit setup" });
    await expect(exit).toBeVisible();
    await expect(exit).toHaveAttribute("href", "/");
    await expect(banner.getByRole("navigation")).toHaveCount(0);
    await expect(banner.getByRole("button")).toHaveCount(0);
    await expect(banner.getByRole("link", { name: "Sign in" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page, width);
    await expectNoAxeViolations(page);

    await exit.click();
    await expect(page).toHaveURL((url) => url.pathname === "/");
  });
}
