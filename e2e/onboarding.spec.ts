import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const draftKey = "buzzscout:onboarding:v2";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;

async function addToken(page: Page, label: string, value: string) {
  await page.getByRole("textbox", { name: label }).fill(value);
  await page.keyboard.press("Enter");
}

async function completeRoleStep(page: Page) {
  await page.getByLabel("Role 1", { exact: true }).fill("Backend Engineer");
  await page.getByLabel("Years of experience for role 1").fill("4");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 2 of 4: Location")).toBeVisible();
}

async function completeLocationStep(page: Page) {
  await page.getByLabel("Location").selectOption("london");
  await page.getByLabel("Work mode").selectOption("hybrid");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 3 of 4: Salary")).toBeVisible();
}

async function completeSalaryStep(page: Page) {
  await page.getByLabel("Minimum salary (optional)").fill("65000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 4 of 4: Must-haves")).toBeVisible();
}

async function reachLastStep(page: Page) {
  await page.goto("/onboarding");
  await completeRoleStep(page);
  await completeLocationStep(page);
  await completeSalaryStep(page);
  await addToken(page, "Skills (optional)", "TypeScript");
}

test("a guest answers the steps, reloads halfway and resumes where they left off", async ({
  page,
}) => {
  await page.goto("/onboarding");
  await expect(page.getByText("Step 1 of 4: Role")).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText("Role");

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Enter at least one role.",
  );
  await expect(page.getByText("Step 1 of 4: Role")).toBeVisible();

  await completeRoleStep(page);
  await completeLocationStep(page);

  await page.reload();
  await expect(page.getByText("Step 3 of 4: Salary")).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText("Salary");

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel("Location")).toHaveValue("london");
  await expect(page.getByLabel("Work mode")).toHaveValue("hybrid");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel("Role 1", { exact: true })).toHaveValue(
    "Backend Engineer",
  );
  await expect(page.getByLabel("Years of experience for role 1")).toHaveValue(
    "4",
  );
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await completeSalaryStep(page);
  await expect(
    page.getByRole("button", { name: "See jobs", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create an account to keep this" }),
  ).toBeVisible();
});

test("see jobs opens the results for the answers given", async ({ page }) => {
  await reachLastStep(page);
  await page.getByRole("button", { name: "See jobs", exact: true }).click();

  await expect(page).toHaveURL(/\/search\?/);
  const query = new URL(page.url()).searchParams;
  expect(query.getAll("roles")).toEqual(["Backend Engineer"]);
  expect(query.getAll("roleYears")).toEqual(["4"]);
  expect(Object.fromEntries(query)).toMatchObject({
    location: "london",
    workMode: "hybrid",
    minSalary: "65000",
    salaryPeriod: "year",
    salaryCurrency: "GBP",
    skills: "typescript",
  });
});

test("creating an account keeps the draft and carries the way back to the answers", async ({
  page,
}) => {
  await reachLastStep(page);
  await page
    .getByRole("button", { name: "Create an account to keep this" })
    .click();

  await expect(page).toHaveURL(/\/sign-up\?/);
  const url = new URL(page.url());
  expect(url.pathname).toBe("/sign-up");
  expect(url.searchParams.get("next")).toBe("/onboarding/complete");

  const draft = await page.evaluate(
    (key) => localStorage.getItem(key),
    draftKey,
  );
  expect(JSON.parse(draft ?? "null")).toMatchObject({
    version: 2,
    step: 4,
    values: {
      roles: [{ title: "Backend Engineer", years: "4" }],
      location: "london",
      workMode: "hybrid",
      minSalary: "65000",
      skills: ["typescript"],
    },
  });
});

test("discards a draft holding anything but criteria and starts at the first step", async ({
  page,
}) => {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [
      draftKey,
      JSON.stringify({
        version: 2,
        step: 3,
        values: {
          roles: [{ title: "QA", years: "" }],
          email: "ada@example.com",
        },
      }),
    ],
  );
  await page.goto("/onboarding");

  await expect(page.getByText("Step 1 of 4: Role")).toBeVisible();
  await expect(page.getByText("ada@example.com")).toHaveCount(0);
});

test("every step has no WCAG AA violations or horizontal overflow at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 800 });
  await page.goto("/onboarding");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Enter at least one role.",
  );

  async function expectAccessibleAndFitting() {
    const results = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
    expect(results.violations).toEqual([]);
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBe(MOBILE_WIDTH);
  }

  await expectAccessibleAndFitting();
  await completeRoleStep(page);
  await expectAccessibleAndFitting();
  await completeLocationStep(page);
  await page.getByLabel("Minimum salary (optional)").fill("65000");
  await expectAccessibleAndFitting();
  await page.getByRole("button", { name: "Continue" }).click();
  await addToken(page, "Skills (optional)", "TypeScript");
  await expect(
    page.getByRole("button", { name: "Create an account to keep this" }),
  ).toBeVisible();
  await expectAccessibleAndFitting();
});
