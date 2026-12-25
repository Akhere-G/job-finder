import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { profiles, relations } from "../db/schema";

const password = "correct-horse-battery";

const protectedPages = [
  { path: "/searches", title: "Saved searches" },
  { path: "/applications", title: "Applications" },
  { path: "/settings", title: "Settings" },
  { path: "/profile", title: "Profile" },
];

const memberNavigation = [
  "Signals",
  "New search",
  "Saved searches",
  "Saved",
  "Applications",
  "Notifications",
];
const WIDTHS = [1280, 390, 320];
const HEIGHT = 800;
const MIN_TARGET = 44;
const MAX_TABS = 20;
const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

function accountMenuButton(page: Page) {
  return page.getByRole("button", { name: "Account menu", exact: true });
}

function tabKey(browserName: string) {
  return browserName === "webkit" && process.platform === "darwin"
    ? "Alt+Tab"
    : "Tab";
}

async function tabUntilFocused(
  page: Page,
  browserName: string,
  target: Locator,
) {
  await expect(target).toBeVisible();
  for (let press = 0; press < MAX_TABS; press += 1) {
    await page.keyboard.press(tabKey(browserName));
    if (
      await target.evaluate((element) => element === document.activeElement)
    ) {
      return;
    }
  }
  throw new Error("The target never received keyboard focus");
}

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(WCAG_AA_TAGS)
    .analyze();
  expect(results.violations).toEqual([]);
}

function uniqueEmail() {
  return `nav-${randomUUID()}@example.com`;
}

async function createAccount(page: Page, baseURL: string | undefined) {
  const email = uniqueEmail();
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: { email, password, name: "" },
  });
  expect(response.ok()).toBe(true);
  const body: { user: { id: string } } = await response.json();
  await page.context().clearCookies();
  return { email, userId: body.user.id };
}

async function createProfile(userId: string) {
  const db = drizzle(process.env.E2E_DATABASE_URL ?? "", { relations });
  await db.insert(profiles).values({ userId });
  await db.$client.end();
}

async function signInFromPrompt(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

for (const { path, title } of protectedPages) {
  test(`${path} sends a signed-out visitor to sign in and keeps the way back`, async ({
    page,
  }) => {
    await page.goto(path);

    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/sign-in" && url.searchParams.get("next") === path,
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Sign in" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
  });
}

test.describe("with the isolated database", () => {
  test.beforeEach(() => {
    test.skip(
      !process.env.E2E_DATABASE_URL,
      "Requires the isolated Playwright database.",
    );
  });

  test("a person signs in from a protected page, lands back on it and signs out from the account menu", async ({
    page,
    baseURL,
  }) => {
    const { email } = await createAccount(page, baseURL);

    await page.goto("/settings");
    await signInFromPrompt(page, email);

    await expect(page).toHaveURL(/\/settings$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Settings" }),
    ).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const name of memberNavigation) {
      await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expect(nav.getByRole("link", { name: "Sign in" })).toHaveCount(0);
    await expect(accountMenuButton(page)).toHaveText(
      email.charAt(0).toUpperCase(),
    );

    await accountMenuButton(page).click();
    await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
    await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Sign in" }),
    ).toBeVisible();
    await expect(accountMenuButton(page)).toHaveCount(0);

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsettings$/);
  });

  test("the signed-in header fits a 320 px screen with the account menu open", async ({
    page,
    baseURL,
  }) => {
    const { email } = await createAccount(page, baseURL);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/settings");
    await signInFromPrompt(page, email);
    await accountMenuButton(page).click();

    const menuLink = page.getByRole("link", { name: "Settings" });
    await expect(menuLink).toBeVisible();
    const box = await menuLink.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
    expect(box?.height).toBeGreaterThanOrEqual(MIN_TARGET);
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBe(320);
  });

  test("/searches gives a member an accessible shell that fits at 1280, 390 and 320 px", async ({
    page,
    baseURL,
  }) => {
    const { email, userId } = await createAccount(page, baseURL);
    await createProfile(userId);
    await page.goto("/sign-in");
    await signInFromPrompt(page, email);
    await expect(page).toHaveURL(/\/searches$/);

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: HEIGHT });
      await page.goto("/searches");

      await expect(page).toHaveTitle("Saved searches | BuzzScout");
      await expect(
        page.getByRole("heading", { level: 1, name: "Saved searches" }),
      ).toBeVisible();
      await expect(
        page.getByRole("main").getByRole("link", { name: "New saved search" }),
      ).toHaveAttribute("href", "/searches/new");
      await expect(accountMenuButton(page)).toBeVisible();
      expect(
        await page.locator("html").evaluate((html) => html.scrollWidth),
      ).toBe(width);
      await expectNoAxeViolations(page);

      const menu = page
        .getByRole("banner")
        .getByRole("button", { name: "Menu", exact: true });
      if (width < 640) await menu.click();
      else await expect(menu).toBeHidden();
      const nav = page.getByRole("navigation", { name: "Main" });
      for (const name of memberNavigation) {
        const link = nav.getByRole("link", { name, exact: true });
        await expect(link).toBeVisible();
        const box = await link.boundingBox();
        expect(box?.x).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
        expect(box?.height).toBeGreaterThanOrEqual(MIN_TARGET);
      }
      await expect(
        nav.getByRole("link", { name: "Saved searches", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        nav.getByRole("link", { name: "New search", exact: true }),
      ).toHaveAttribute("href", "/search");
      expect(
        await page.locator("html").evaluate((html) => html.scrollWidth),
      ).toBe(width);
      await expectNoAxeViolations(page);
    }

    await page
      .getByRole("main")
      .getByRole("link", { name: "New saved search" })
      .click();
    await expect(page).toHaveURL(/\/searches\/new$/);
    await expect(page).toHaveTitle("New saved search | BuzzScout");
    await expect(
      page.getByRole("heading", { level: 1, name: "New saved search" }),
    ).toBeVisible();
  });

  test("a member opens, walks and closes the account menu with the keyboard", async ({
    browserName,
    page,
    baseURL,
  }) => {
    const { email } = await createAccount(page, baseURL);
    await page.goto("/settings");
    await signInFromPrompt(page, email);
    await expect(page).toHaveURL(/\/settings$/);

    const trigger = accountMenuButton(page);
    await tabUntilFocused(page, browserName, trigger);
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();

    for (const control of [
      page.getByRole("banner").getByRole("link", { name: "Settings" }),
      page.getByRole("banner").getByRole("link", { name: "Privacy" }),
      page.getByRole("banner").getByRole("button", { name: "Sign out" }),
    ]) {
      await page.keyboard.press(tabKey(browserName));
      await expect(control).toBeFocused();
    }

    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
    await expect(page.getByText(`Signed in as ${email}`)).toHaveCount(0);

    await page.keyboard.press("Enter");
    await page.keyboard.press(tabKey(browserName));
    await page.keyboard.press(tabKey(browserName));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByText(`Signed in as ${email}`)).toHaveCount(0);
  });

  test("signing in without a profile sends a person on to onboarding", async ({
    page,
    baseURL,
  }) => {
    const { email } = await createAccount(page, baseURL);

    await page.goto("/sign-in");
    await signInFromPrompt(page, email);

    await expect(page).toHaveURL(/\/onboarding$/);
  });

  test("a person with a profile stays on their searches", async ({
    page,
    baseURL,
  }) => {
    const { email, userId } = await createAccount(page, baseURL);
    await createProfile(userId);

    await page.goto("/sign-in");
    await signInFromPrompt(page, email);

    await expect(page).toHaveURL(/\/searches$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Saved searches" }),
    ).toBeVisible();
  });

  test("a person with a profile who opens onboarding is sent to their searches", async ({
    page,
    baseURL,
  }) => {
    const { email, userId } = await createAccount(page, baseURL);
    await createProfile(userId);
    await page.goto("/sign-in");
    await signInFromPrompt(page, email);
    await expect(page).toHaveURL(/\/searches$/);

    await page.goto("/onboarding");

    await expect(page).toHaveURL(/\/searches$/);
  });

  test("a signed-in person without a profile can answer the onboarding steps", async ({
    page,
    baseURL,
  }) => {
    const { email } = await createAccount(page, baseURL);
    await page.goto("/sign-in");
    await signInFromPrompt(page, email);
    await expect(page).toHaveURL(/\/onboarding$/);

    await expect(page.getByText("Step 1 of 4: Role")).toBeVisible();
  });
});
