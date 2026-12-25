import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
});

async function createAccount(page: Page, baseURL: string | undefined) {
  const signUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: {
      email: `profile-${randomUUID()}@example.com`,
      password,
      name: "",
    },
  });
  expect(signUp.ok()).toBe(true);
}

async function fillProfile(page: Page) {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Set up my profile" }).click();
  await page
    .getByRole("textbox", { name: "Target roles" })
    .fill("Frontend Engineer");
  await page.keyboard.press("Enter");
  await page.getByLabel("Minimum pay").fill("50,000");
  await page.getByLabel("Home town").fill("Reading, Berkshire");
  await page.getByRole("checkbox", { name: "Remote" }).check();
  await page.getByRole("button", { name: "Add experience" }).click();
  await page.getByLabel("Job title").fill("Frontend Engineer");
  await page.getByLabel("Start month").selectOption("03");
  await page.getByLabel("Start year").selectOption("2020");
  await page.getByRole("checkbox", { name: "I work here now" }).check();
}

test("a person fills in and saves their profile, and sees it after a reload", async ({
  page,
  baseURL,
}) => {
  await createAccount(page, baseURL);
  await fillProfile(page);

  await expect(page.getByText(/About \d+ years in total/)).toBeVisible();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();

  await page.reload();

  await expect(page.getByLabel("Home town")).toHaveValue("Reading, Berkshire");
  await expect(
    page.getByRole("heading", { level: 3, name: "Frontend Engineer" }),
  ).toBeVisible();
  await expect(page.getByText(/About \d+ years in total/)).toBeVisible();
});

test("the profile form has no WCAG AA violations or overflow at 320 px", async ({
  page,
  baseURL,
}) => {
  await createAccount(page, baseURL);
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  await fillProfile(page);

  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
});
