import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("submits with the keyboard and restores the criteria on edit", async ({
  browserName,
  page,
}) => {
  // Safari on macOS uses Option+Tab to include controls and links in tab order.
  const tab = () =>
    page.keyboard.press(
      browserName === "webkit" && process.platform === "darwin"
        ? "Alt+Tab"
        : "Tab",
    );
  await page.goto("/search");
  await expect(
    page.getByRole("heading", { name: "Find your next role" }),
  ).toBeVisible();

  const roles = page.getByRole("textbox", { name: "Roles" });
  await expect(roles).toBeVisible();
  await tab();
  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await tab();
  await expect(roles).toBeFocused();
  await page.keyboard.type("Backend Engineer");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Platform Engineer");
  await page.keyboard.press("Enter");

  const location = page.getByLabel("Location");
  await tab();
  await tab();
  await expect(location).toBeFocused();
  await page.keyboard.press("l");
  await expect(location).toHaveValue("london");

  await tab();
  await expect(page.getByLabel("Work mode")).toBeFocused();
  await page.keyboard.press("h");
  await expect(page.getByLabel("Work mode")).toHaveValue("hybrid");
  await tab();
  await expect(page.getByLabel("Level (optional)")).toBeFocused();
  await expect(page.getByLabel("Level (optional)")).toHaveValue("");
  await tab();
  await page.keyboard.type("0");
  await tab();
  await page.keyboard.type("65000");
  await tab();
  await expect(page.getByLabel("Salary period")).toBeFocused();
  await tab();
  await expect(page.getByLabel("Currency")).toBeFocused();
  await tab();
  await expect(page.getByLabel("Skills (optional)")).toBeFocused();
  await page.keyboard.type("TypeScript");
  await tab();
  await tab();
  await expect(page.getByRole("button", { name: "Show jobs" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/jobs\?/);
  const query = new URL(page.url()).searchParams;
  expect(query.getAll("roles")).toEqual([
    "Backend Engineer",
    "Platform Engineer",
  ]);
  expect(Object.fromEntries(query)).toMatchObject({
    location: "london",
    workMode: "hybrid",
    yearsExperience: "0",
    minSalary: "65000",
    salaryPeriod: "year",
    salaryCurrency: "GBP",
    skills: "typescript",
  });

  const editSearch = page
    .getByRole("complementary")
    .getByRole("link", { name: "Edit search" });
  await expect(editSearch).toBeVisible();
  await expect(page.getByText("Loading results…", { exact: true })).toHaveCount(
    0,
  );
  await editSearch.press("Enter");
  await expect(page).toHaveURL(/\/search\?/);
  const searchForm = page.getByRole("form", { name: "Search criteria" });
  for (const token of ["Backend Engineer", "Platform Engineer", "typescript"]) {
    await expect(
      page.getByRole("button", { name: `Remove ${token}` }),
    ).toBeVisible();
  }
  await expect(searchForm.getByLabel("Location")).toHaveValue("london");
  await expect(searchForm.getByLabel("Work mode")).toHaveValue("hybrid");
  await expect(
    searchForm.getByLabel("Years of experience (optional)"),
  ).toHaveValue("0");
  await expect(searchForm.getByLabel("Minimum salary (optional)")).toHaveValue(
    "65000",
  );
  await expect(searchForm.getByLabel("Salary period")).toHaveValue("year");
  await expect(searchForm.getByLabel("Currency")).toHaveValue("GBP");
});

test("validation has no WCAG AA violations or horizontal overflow at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/search");
  await page.getByRole("button", { name: "Show jobs" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Enter at least one role.",
  );

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    320,
  );
});
