import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { relations, savedSearches } from "../db/schema";
import { employerName } from "./seed-database";

const draftKey = "buzzscout:onboarding:v2";
const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;
const searchPath = /\/searches\/[0-9a-f-]{36}$/;

const repeatDraft = {
  version: 2,
  step: 4,
  values: {
    roles: [{ title: "Data Engineer", years: "3" }],
    location: "london",
    workMode: "hybrid",
    seniority: "",
    minSalary: "",
    salaryPeriod: "year",
    salaryCurrency: "GBP",
    skills: ["typescript"],
  },
};

const onboardingBody = {
  criteria: {
    roles: [{ title: "Backend Engineer" }],
    location: "london",
    workMode: "hybrid",
  },
  profile: { summary: null, skills: [], yearsExperience: null },
};

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
});

async function addToken(page: Page, label: string, value: string) {
  await page.getByRole("textbox", { name: label }).fill(value);
  await page.keyboard.press("Enter");
}

async function answerOnboardingSteps(page: Page) {
  await page.goto("/onboarding");
  await page.getByLabel("Role 1", { exact: true }).fill("Backend Engineer");
  await page.getByLabel("Years of experience for role 1").fill("4");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Location").selectOption("london");
  await page.getByLabel("Work mode").selectOption("hybrid");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 4 of 4: Must-haves")).toBeVisible();
  await addToken(page, "Skills (optional)", "TypeScript");
}

async function signUpFromOnboarding(page: Page) {
  await page
    .getByRole("button", { name: "Create an account to keep this" })
    .click();
  await expect(page).toHaveURL(/\/sign-up\?/);
  await page
    .getByLabel("Email address")
    .fill(`onboarding-${randomUUID()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("checkbox", { name: /16 or over/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
}

async function createOnboardedAccount(page: Page, baseURL: string | undefined) {
  const origin = baseURL ?? "";
  const signUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email: `onboarded-${randomUUID()}@example.com`,
      password,
      name: "",
    },
  });
  expect(signUp.ok()).toBe(true);
  const { user }: { user: { id: string } } = await signUp.json();
  const onboarding = await page.request.post("/api/onboarding", {
    headers: { origin, "Idempotency-Key": randomUUID() },
    data: onboardingBody,
  });
  expect(onboarding.status()).toBe(201);
  return user.id;
}

async function storeDraft(page: Page) {
  await page.goto("/searches");
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [draftKey, JSON.stringify(repeatDraft)],
  );
}

async function activeSearchCount(userId: string) {
  const db = drizzle(process.env.E2E_DATABASE_URL ?? "", { relations });
  try {
    const rows = await db
      .select({ id: savedSearches.id })
      .from(savedSearches)
      .where(
        and(
          eq(savedSearches.userId, userId),
          eq(savedSearches.status, "active"),
        ),
      );
    return rows.length;
  } finally {
    await db.$client.end();
  }
}

test("a guest answers the steps, signs up, confirms career fields and sees the first results", async ({
  page,
}) => {
  await answerOnboardingSteps(page);
  await signUpFromOnboarding(page);

  await expect(page).toHaveURL(/\/onboarding\/complete$/);
  await expect(
    page.getByRole("button", { name: "Remove typescript" }),
  ).toBeVisible();
  await expect(page.getByLabel("Years of experience (optional)")).toHaveValue(
    "4",
  );
  await page.getByLabel("Career summary (optional)").fill("Payments APIs");
  await page.getByRole("button", { name: "Start my search" }).click();

  await expect(page).toHaveURL(searchPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "Backend Engineer in London" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /results/i })).toBeVisible();
  await expect(page.getByText(employerName).first()).toBeVisible();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), draftKey),
  ).toBeNull();
});

test("repeating onboarding offers to save as another search and ends with two active searches", async ({
  page,
  baseURL,
}) => {
  const userId = await createOnboardedAccount(page, baseURL);
  await storeDraft(page);
  expect(await activeSearchCount(userId)).toBe(1);

  await page.goto("/onboarding/complete");
  await page.getByRole("button", { name: "Start my search" }).click();
  await expect(
    page.getByRole("button", { name: "Save as another search" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Discard" })).toBeVisible();
  expect(await activeSearchCount(userId)).toBe(1);

  await page.getByRole("button", { name: "Save as another search" }).click();

  await expect(page).toHaveURL(searchPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "Data Engineer in London" }),
  ).toBeVisible();
  expect(await activeSearchCount(userId)).toBe(2);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), draftKey),
  ).toBeNull();
});

test("discarding on a repeat visit clears the draft and saves nothing", async ({
  page,
  baseURL,
}) => {
  const userId = await createOnboardedAccount(page, baseURL);
  await storeDraft(page);

  await page.goto("/onboarding/complete");
  await page.getByRole("button", { name: "Start my search" }).click();
  await page.getByRole("button", { name: "Discard" }).click();

  await expect(page).toHaveURL(/\/searches$/);
  expect(await activeSearchCount(userId)).toBe(1);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), draftKey),
  ).toBeNull();
});

test("the career fields page and the already-onboarded choice have no WCAG AA violations or overflow at 320 px", async ({
  page,
  baseURL,
}) => {
  await createOnboardedAccount(page, baseURL);
  await storeDraft(page);
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });

  async function expectAccessibleAndFitting() {
    const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
    expect(results.violations).toEqual([]);
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBe(MOBILE_WIDTH);
  }

  await page.goto("/onboarding/complete");
  await expect(
    page.getByRole("button", { name: "Start my search" }),
  ).toBeVisible();
  await expectAccessibleAndFitting();

  await page.getByRole("button", { name: "Start my search" }).click();
  await expect(
    page.getByRole("button", { name: "Save as another search" }),
  ).toBeVisible();
  await expectAccessibleAndFitting();
});
