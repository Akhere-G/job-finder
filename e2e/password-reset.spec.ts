import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { emailsSentTo, linkIn } from "./email-outbox";

const oldPassword = "correct-horse-battery";
const newPassword = "replacement-battery-staple";
const resetSubject = "Reset your BuzzScout password";
const expiredTitle = "This link has expired";

function uniqueEmail() {
  return `reset-${randomUUID()}@example.com`;
}

function resetEmailsTo(address: string) {
  return emailsSentTo(address).filter(
    (email) => email.subject === resetSubject,
  );
}

async function createAccount(page: Page, baseURL: string | undefined) {
  const email = uniqueEmail();
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: { email, password: oldPassword, name: "" },
  });
  expect(response.ok()).toBe(true);
  await page.context().clearCookies();
  return email;
}

async function requestResetLink(page: Page, email: string) {
  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Check your email" }),
  ).toBeVisible();
}

async function signIn(page: Page, email: string, secret: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function expectExpiredPanel(page: Page) {
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(
    expiredTitle,
  );
  await expect(
    main.getByRole("link", { name: "Request a new link" }),
  ).toHaveAttribute("href", "/forgot-password");
  await expect(main.getByLabel("New password")).toHaveCount(0);
}

test.describe("with the isolated database", () => {
  test.beforeEach(() => {
    test.skip(
      !process.env.E2E_DATABASE_URL,
      "Requires the isolated Playwright database.",
    );
  });

  test("a person resets a forgotten password from the emailed link, once", async ({
    page,
    baseURL,
  }) => {
    const email = await createAccount(page, baseURL);

    await requestResetLink(page, email);
    await expect(page.getByRole("main")).toContainText(email);
    await expect.poll(() => resetEmailsTo(email).length).toBe(1);
    const link = linkIn(resetEmailsTo(email)[0]);

    await page.goto(link);
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/reset-password" && url.searchParams.has("token"),
    );
    await page.getByLabel("New password").fill(newPassword);
    await page.getByRole("button", { name: "Set new password" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Password changed" }),
    ).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("link", { name: "Sign in", exact: true })
      .click();
    await expect(page).toHaveURL(/\/sign-in$/);

    await signIn(page, email, oldPassword);
    await expect(
      page.getByRole("main").getByText("Email or password is incorrect.", {
        exact: false,
      }),
    ).toBeVisible();

    await page.getByLabel("Password", { exact: true }).fill(newPassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/onboarding$/);

    await page.context().clearCookies();
    await page.goto(link);
    await expectExpiredPanel(page);
  });

  test("an unknown address gets the same confirmation and no email", async ({
    page,
    baseURL,
  }) => {
    const unknown = uniqueEmail();
    const registered = await createAccount(page, baseURL);

    await requestResetLink(page, unknown);
    const confirmation = await page.getByRole("status").innerText();
    await requestResetLink(page, registered);

    expect(confirmation).toContain(unknown);
    expect(await page.getByRole("status").innerText()).toBe(
      confirmation.replaceAll(unknown, registered),
    );
    await expect.poll(() => resetEmailsTo(registered).length).toBe(1);
    expect(resetEmailsTo(unknown)).toEqual([]);
  });

  test("a link that cannot be used shows the expired panel", async ({
    page,
  }) => {
    await page.goto("/reset-password?token=not-a-real-token");
    await page.getByLabel("New password").fill(newPassword);
    await page.getByRole("button", { name: "Set new password" }).click();
    await expectExpiredPanel(page);

    await page.goto("/reset-password");
    await expectExpiredPanel(page);

    await page.goto("/reset-password?error=INVALID_TOKEN");
    await expectExpiredPanel(page);
    await page.getByRole("link", { name: "Request a new link" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
  });
});

test("both pages stay out of search results and the reset page sends no referrer", async ({
  page,
}) => {
  await page.goto("/forgot-password");
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
    "content",
    /noindex/,
  );
  await expect(page).toHaveTitle("Reset your password | BuzzScout");

  await page.goto("/reset-password?token=anything");
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
    "content",
    /noindex/,
  );
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute(
    "content",
    "no-referrer",
  );
  await expect(page).toHaveTitle("Set a new password | BuzzScout");
});

for (const screen of [
  {
    name: "forgot password",
    path: "/forgot-password",
    title: "Reset your password",
  },
  {
    name: "set new password",
    path: "/reset-password?token=anything",
    title: "Set a new password",
  },
  {
    name: "expired link",
    path: "/reset-password?error=INVALID_TOKEN",
    title: expiredTitle,
  },
]) {
  test(`the ${screen.name} screen has no WCAG AA violations or overflow at 320 px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(screen.path);
    await expect(
      page.getByRole("main").getByRole("heading", { level: 1 }),
    ).toHaveText(screen.title);

    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();

    expect(accessibility.violations).toEqual([]);
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBe(320);
  });
}
