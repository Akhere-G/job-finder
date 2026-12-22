import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { profiles, relations } from "../db/schema";

const password = "correct-horse-battery";

const protectedPages = [
  { path: "/searches", title: "Searches" },
  { path: "/applications", title: "Applications" },
  { path: "/settings", title: "Settings" },
];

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
    for (const name of ["Search", "Searches", "Saved", "Applications"]) {
      await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expect(nav.getByRole("link", { name: "Sign in" })).toHaveCount(0);

    await page.getByRole("button", { name: "Account", exact: true }).click();
    await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expect(
      page.getByRole("navigation", { name: "Main" }).getByRole("link", {
        name: "Sign in",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Account", exact: true }),
    ).toHaveCount(0);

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
    await page.getByRole("button", { name: "Account", exact: true }).click();

    const menuLink = page.getByRole("link", { name: "Settings" });
    await expect(menuLink).toBeVisible();
    const box = await menuLink.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBe(320);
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
      page.getByRole("heading", { level: 1, name: "Searches" }),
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
