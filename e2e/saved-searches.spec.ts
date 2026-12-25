import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { profiles, relations } from "../db/schema";
import { bestTitle, employerName } from "./seed-database";

const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;
const searchPath = /\/searches\/[0-9a-f-]{36}$/;
const criteriaQuery = new URLSearchParams({
  roles: bestTitle,
  location: "london",
  workMode: "hybrid",
});

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
});

async function createAccount(page: Page, baseURL: string | undefined) {
  const email = `searches-${randomUUID()}@example.com`;
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: { email, password, name: "" },
  });
  expect(response.ok()).toBe(true);
  const body: { user: { id: string } } = await response.json();
  return { email, userId: body.user.id };
}

async function createProfile(userId: string) {
  const db = drizzle(process.env.E2E_DATABASE_URL ?? "", { relations });
  await db.insert(profiles).values({ userId });
  await db.$client.end();
}

async function expectAccessible(page: Page) {
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  expect(accessibility.violations).toEqual([]);
}

test("a signed-in person creates, runs, edits, pauses and archives a search", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  const { userId } = await createAccount(page, baseURL);
  await createProfile(userId);

  await page.goto(`/searches/new?${criteriaQuery}`);
  await expect(page.getByLabel("Location")).toHaveValue("london");
  await page.getByRole("button", { name: "Create search" }).click();

  await expect(page).toHaveURL(searchPath);
  const title = page.getByRole("heading", { level: 1 });
  const name = await title.innerText();
  await expect(
    page.getByRole("heading", { name: "Latest matches" }),
  ).toBeVisible();
  await expect(page.getByText(employerName).first()).toBeVisible();
  await expect(
    page.getByRole("combobox", {
      name: `Application status for ${bestTitle} at ${employerName}`,
    }),
  ).toBeVisible();

  await page.getByText("Edit criteria").click();
  await page.getByLabel("Years of experience for role 1").fill("3");
  await expect(page.getByText("You have unsaved changes.")).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("main").getByText(/^Saved/)).toBeVisible();

  const runs = page.getByRole("list", { name: "Past runs" });
  await expect(runs.getByRole("listitem")).toHaveCount(2);
  await expect(runs.getByText("Latest")).toHaveCount(1);

  await runs
    .getByRole("link", { name: /View run/ })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: /^Run from/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Criteria used" }),
  ).toBeVisible();
  await expect(page.getByText(employerName).first()).toBeVisible();
  await page.goBack();

  await page.getByRole("button", { name: `Pause ${name}` }).click();
  await expect(page.getByText(`${name} paused.`)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Run now/ })).toHaveCount(0);

  await page.getByRole("button", { name: `Archive ${name}` }).click();
  await expect(page.getByText(`${name} archived.`)).toBeVisible();

  await page.goto("/searches");
  const archived = page.locator("details", {
    hasText: "Archived (1)",
  });
  await expect(archived).toBeVisible();
  await expect(archived).not.toHaveAttribute("open", "");
});

async function createSearchForNewAccount(
  page: Page,
  baseURL: string | undefined,
) {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  const { userId } = await createAccount(page, baseURL);
  await createProfile(userId);
  await page.goto(`/searches/new?${criteriaQuery}`);
  await page.getByRole("button", { name: "Create search" }).click();
  await expect(page).toHaveURL(searchPath);
  await expect(page.getByText(employerName).first()).toBeVisible();
}

test("run now shows a pending state and then the results", async ({
  page,
  baseURL,
}) => {
  await createSearchForNewAccount(page, baseURL);

  await page.getByRole("button", { name: /^Run now/ }).click();

  await expect(page.getByText(/^Updating your matches/)).toBeVisible();
  await expect(page.getByText("Results are ready.")).toBeVisible();
  const runs = page.getByRole("list", { name: "Past runs" });
  await expect(runs.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText(employerName).first()).toBeVisible();
});

test("a saved search page has no WCAG AA violations or overflow at 320 px", async ({
  page,
  baseURL,
}) => {
  await createSearchForNewAccount(page, baseURL);

  await expectAccessible(page);
});

test("a past run page has no WCAG AA violations or overflow at 320 px", async ({
  page,
  baseURL,
}) => {
  await createSearchForNewAccount(page, baseURL);
  await page.getByRole("link", { name: /View run/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: /^Run from/ }),
  ).toBeVisible();

  await expectAccessible(page);
});

test("the searches list has no WCAG AA violations or overflow at 320 px", async ({
  page,
  baseURL,
}) => {
  await createSearchForNewAccount(page, baseURL);
  await page.goto("/searches");
  await expect(
    page.getByRole("list", { name: "Saved searches" }),
  ).toBeVisible();

  await expectAccessible(page);
});

test("a guest saves a search from the results by signing in first", async ({
  page,
  baseURL,
}) => {
  const { email } = await createAccount(page, baseURL);
  await page.context().clearCookies();

  await page.goto(`/jobs?${criteriaQuery}`);
  await page.getByRole("link", { name: "Save this search" }).click();

  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/sign-in" &&
      (url.searchParams.get("next") ?? "").startsWith("/searches/new?"),
  );
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page).toHaveURL(/\/searches\/new\?/);
  await expect(page.getByLabel("Location")).toHaveValue("london");
  await page.getByRole("button", { name: "Create search" }).click();
  await expect(page).toHaveURL(searchPath);
  await expect(page.getByText(employerName).first()).toBeVisible();
});

test("a signed-in person saves the search straight from the results", async ({
  page,
  baseURL,
}) => {
  await createAccount(page, baseURL);

  await page.goto(`/jobs?${criteriaQuery}`);
  await page.getByRole("button", { name: "Save this search" }).click();

  await expect(page).toHaveURL(searchPath);
  await expect(page.getByText(employerName).first()).toBeVisible();
});
