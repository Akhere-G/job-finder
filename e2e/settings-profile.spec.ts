import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;
const SKILLS = "Skills (optional)";
const YEARS = "Years of experience (optional)";

const onboardingBody = {
  criteria: {
    roles: ["Backend Engineer"],
    location: "london",
    workMode: "hybrid",
  },
  profile: {
    summary: "Payments APIs",
    skills: ["typescript"],
    yearsExperience: 2,
  },
};

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
});

async function createOnboardedAccount(page: Page, baseURL: string | undefined) {
  const origin = baseURL ?? "";
  const signUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email: `settings-${randomUUID()}@example.com`,
      password,
      name: "",
    },
  });
  expect(signUp.ok()).toBe(true);
  const onboarding = await page.request.post("/api/onboarding", {
    headers: { origin, "Idempotency-Key": randomUUID() },
    data: onboardingBody,
  });
  expect(onboarding.status()).toBe(201);
}

test("a signed-in person edits their skills and years of experience in Settings and sees them after a reload", async ({
  page,
  baseURL,
}) => {
  await createOnboardedAccount(page, baseURL);

  await page.goto("/settings");
  await expect(page.getByLabel(YEARS)).toHaveValue("2");
  await expect(
    page.getByRole("button", { name: "Remove typescript" }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: SKILLS }).fill("Playwright");
  await page.keyboard.press("Enter");
  await page.getByLabel(YEARS).fill("7");
  await page.getByRole("button", { name: "Save profile" }).click();

  await expect(page.getByText("Profile saved")).toBeVisible();

  await page.reload();

  await expect(page.getByLabel(YEARS)).toHaveValue("7");
  await expect(
    page.getByRole("button", { name: "Remove typescript" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove playwright" }),
  ).toBeVisible();
});

test("the Profile section has no WCAG AA violations or overflow at 320 px", async ({
  page,
  baseURL,
}) => {
  await createOnboardedAccount(page, baseURL);
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });

  await page.goto("/settings");
  await expect(
    page.getByRole("button", { name: "Save profile" }),
  ).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
});
