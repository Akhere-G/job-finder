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
      email: `daily-jobs-${randomUUID()}@example.com`,
      password,
      name: "",
    },
  });
  expect(signUp.ok()).toBe(true);
}

async function saveProfile(page: Page) {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Set up my profile" }).click();
  await page
    .getByRole("combobox", { name: "Target roles" })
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
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();
}

test("a signed-in person without a Profile is asked to set one up on Jobs", async ({
  page,
  baseURL,
}) => {
  await createAccount(page, baseURL);
  await page.goto("/jobs");

  await expect(
    page.getByRole("heading", { level: 1, name: "Jobs" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Set up my profile" }),
  ).toHaveAttribute("href", "/profile");
});

test("Jobs shows today's matches by keyboard with no WCAG AA violations at 320 px", async ({
  page,
  baseURL,
}) => {
  await createAccount(page, baseURL);
  await saveProfile(page);
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  await page.goto("/jobs");

  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "Jobs" }),
  ).toBeVisible();
  const today = main.locator("details", { hasText: "Today" });
  const nothingToday = main.getByRole("heading", { name: "No new jobs today" });
  await expect(today.or(nothingToday).first()).toBeVisible();
  if (await today.count()) {
    await expect(today).toHaveAttribute("open", "");
    await expect(
      main.getByRole("link", { name: "Edit profile" }),
    ).toBeVisible();
    const noMatches = today.getByRole("heading", { name: "No matches today" });
    if (await noMatches.count()) {
      const search = today.getByRole("link", { name: "Search jobs" });
      await search.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/search$/);
      await page.goBack();
    }
  }

  const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
  expect(results.violations).toEqual([]);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    MOBILE_WIDTH,
  );
});
