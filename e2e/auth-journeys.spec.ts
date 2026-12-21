import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const password = "correct-horse-battery";

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
});

function uniqueEmail() {
  return `auth-${randomUUID()}@example.com`;
}

function sessionEmail(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/auth/get-session");
    const session: { user: { email: string } } | null = await response.json();
    return session?.user.email ?? null;
  });
}

async function signOut(page: Page) {
  await page.goto("/saved");
  const status = await page.evaluate(async () => {
    const response = await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    return response.status;
  });
  expect(status).toBe(200);
  expect(await sessionEmail(page)).toBeNull();
}

async function mockGoogle(page: Page, email: string) {
  await page.route("https://accounts.google.com/**", async (route) => {
    const request = new URL(route.request().url()).searchParams;
    const callback = request.get("redirect_uri");
    const state = request.get("state");
    if (!callback || !state) {
      throw new Error("Google was opened without a redirect and state.");
    }
    const allow = new URLSearchParams({ code: email, state });
    const cancel = new URLSearchParams({ error: "access_denied", state });
    await route.fulfill({
      contentType: "text/html",
      body: `<h1>Mock Google</h1>
        <a href="${callback}?${String(allow).replaceAll("&", "&amp;")}">Allow</a>
        <a href="${callback}?${String(cancel).replaceAll("&", "&amp;")}">Cancel</a>`,
    });
  });
}

async function continueWithGoogle(page: Page, choice: "Allow" | "Cancel") {
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("link", { name: choice }).click();
}

async function fillCredentials(page: Page, email: string, secret = password) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(secret);
}

test("a visitor signs up, signs out and signs back in", async ({ page }) => {
  const email = uniqueEmail();

  await page.goto("/sign-up");
  await fillCredentials(page, email);
  await page.getByRole("checkbox", { name: /16 or over/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  expect(await sessionEmail(page)).toBe(email);
  await signOut(page);

  await page.goto("/sign-up");
  await fillCredentials(page, email);
  await page.getByRole("checkbox", { name: /16 or over/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("main").getByText("We couldn’t create an account", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveValue(email);

  await page.goto("/sign-in?next=/saved");
  await fillCredentials(page, email, "wrong-password-entirely");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("main").getByText("Email or password is incorrect.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveValue(email);
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");

  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/saved");
  expect(await sessionEmail(page)).toBe(email);
});

test("Google creates an account only from sign-up and then signs in", async ({
  page,
}) => {
  const email = uniqueEmail();
  await mockGoogle(page, email);

  await page.goto("/sign-in");
  await continueWithGoogle(page, "Allow");
  await expect(page).toHaveURL(/\/sign-in\?.*error=signup_disabled/);
  await expect(
    page.getByRole("main").getByText("Couldn’t sign you in with Google.", {
      exact: false,
    }),
  ).toBeVisible();
  expect(await sessionEmail(page)).toBeNull();

  await page.goto("/sign-up");
  await page.getByRole("checkbox", { name: /16 or over/ }).check();
  await continueWithGoogle(page, "Allow");
  await expect(page).toHaveURL(/\/onboarding$/);
  expect(await sessionEmail(page)).toBe(email);
  await signOut(page);

  await page.goto("/sign-in?next=/saved");
  await continueWithGoogle(page, "Allow");
  await expect(page).toHaveURL((url) => url.pathname === "/saved");
  expect(await sessionEmail(page)).toBe(email);
});

test("cancelling at Google returns to the same screen and keeps next", async ({
  page,
}) => {
  await mockGoogle(page, uniqueEmail());

  await page.goto("/sign-in?next=/saved");
  await continueWithGoogle(page, "Cancel");

  await expect(page).toHaveURL(/\/sign-in\?.*error=access_denied/);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/saved");
  await expect(
    page.getByRole("main").getByText("Google sign-in was cancelled.", {
      exact: false,
    }),
  ).toBeVisible();
  expect(await sessionEmail(page)).toBeNull();
});
