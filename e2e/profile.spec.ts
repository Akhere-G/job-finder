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
  await page.getByRole("link", { name: "Set up my profile" }).click();
  await page.getByRole("button", { name: "Start the form" }).click();
  await page
    .getByRole("combobox", { name: "Target roles" })
    .fill("Frontend Engineer");
  await page.keyboard.press("Enter");
  await page.getByLabel("Minimum pay").fill("50,000");
  await page.getByLabel("Home town").fill("Reading, Berkshire");
  await page.getByRole("checkbox", { name: "Remote" }).check();
  await page.getByRole("button", { name: "Next: experience" }).click();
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
  await page.getByRole("button", { name: "Next: projects" }).click();
  await page.getByRole("button", { name: "Next: preferences" }).click();
  await page
    .getByRole("group", { name: "Sectors to avoid" })
    .getByRole("checkbox", { name: "Consultancy" })
    .check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Your profile is saved" }),
  ).toBeVisible();

  await page.goto("/profile");

  await expect(page.getByLabel("Home town")).toHaveValue("Reading, Berkshire");
  await expect(
    page
      .getByRole("group", { name: "Sectors to avoid" })
      .getByRole("checkbox", { name: "Consultancy" }),
  ).toBeChecked();
  await expect(
    page.getByRole("heading", { level: 3, name: "Frontend Engineer" }),
  ).toBeVisible();
  await expect(page.getByText(/About \d+ years in total/)).toBeVisible();
});

async function expectAccessibleAtMobileWidth(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
}

test("first run, its steps and the saved profile have no WCAG AA violations or overflow at 320 px", async ({
  page,
  baseURL,
}) => {
  await createAccount(page, baseURL);
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  await page.goto("/profile/setup");
  await expectAccessibleAtMobileWidth(page);

  await fillProfile(page);
  await expectAccessibleAtMobileWidth(page);

  await page.getByRole("button", { name: "Next: projects" }).click();
  await page.getByRole("button", { name: "Next: preferences" }).click();
  await expect(
    page.getByRole("group", { name: "Sectors you'd like" }),
  ).toBeVisible();
  await expectAccessibleAtMobileWidth(page);
  await page.getByRole("button", { name: "Skip and save" }).click();
  await expect(
    page.getByRole("heading", { name: "Your profile is saved" }),
  ).toBeVisible();
  await page.goto("/profile");
  await expect(page.getByLabel("Home town")).toHaveValue("Reading, Berkshire");
  await expectAccessibleAtMobileWidth(page);
});
