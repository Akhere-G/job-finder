import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("submits with the keyboard and keeps the criteria in the form above the results", async ({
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
    page.getByRole("heading", { level: 1, name: "Search" }),
  ).toBeVisible();

  const roles = page.getByRole("combobox", {
    name: "Roles you're looking for",
  });
  await expect(roles).toBeVisible();
  await tab();
  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await tab();
  await expect(roles).toBeFocused();
  await page.keyboard.type("backend");
  await expect(
    page.getByRole("option", { name: "Backend Engineer" }),
  ).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(roles).toBeFocused();
  await page.keyboard.type("Platform Engineer");
  await page.keyboard.press("Enter");
  await expect(roles).toHaveValue("");
  await tab();
  await expect(page.getByRole("button", { name: "Add role" })).toBeFocused();

  const location = page.getByLabel("Location");
  await tab();
  await expect(location).toBeFocused();
  await page.keyboard.press("l");
  await expect(location).toHaveValue("london");

  await tab();
  await expect(page.getByLabel("Work mode")).toBeFocused();
  await page.keyboard.press("h");
  await expect(page.getByLabel("Work mode")).toHaveValue("hybrid");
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
  await expect(
    page.getByRole("button", { name: "Search", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/search\?/);
  const query = new URL(page.url()).searchParams;
  expect(query.getAll("roles")).toEqual([
    "Backend Engineer",
    "Platform Engineer",
  ]);
  expect(query.has("roleYears")).toBe(false);
  expect(query.has("seniority")).toBe(false);
  expect(Object.fromEntries(query)).toMatchObject({
    location: "london",
    workMode: "hybrid",
    minSalary: "65000",
    salaryPeriod: "year",
    salaryCurrency: "GBP",
    skills: "typescript",
  });

  const searchForm = page.getByRole("form", { name: "Search criteria" });
  for (const role of ["Backend Engineer", "Platform Engineer"]) {
    await expect(
      searchForm.getByRole("button", { name: `Remove ${role}` }),
    ).toBeVisible();
  }
  await expect(
    searchForm.getByRole("button", { name: "Remove typescript" }),
  ).toBeVisible();
  await expect(searchForm.getByLabel("Location")).toHaveValue("london");
  await expect(searchForm.getByLabel("Work mode")).toHaveValue("hybrid");
  await expect(searchForm.getByLabel("Minimum salary (optional)")).toHaveValue(
    "65000",
  );
  await expect(searchForm.getByLabel("Salary period")).toHaveValue("year");
  await expect(searchForm.getByLabel("Currency")).toHaveValue("GBP");
});

test("loads the roles from an old search link and drops its years and level", async ({
  page,
}) => {
  await page.goto(
    "/search?roles=Backend+Engineer&roles=Data+Engineer&yearsExperience=3&seniority=senior",
  );

  const searchForm = page.getByRole("form", { name: "Search criteria" });
  for (const role of ["Backend Engineer", "Data Engineer"]) {
    await expect(
      searchForm.getByRole("button", { name: `Remove ${role}` }),
    ).toBeVisible();
  }
  await expect(searchForm.getByLabel(/Years of experience/)).toHaveCount(0);
  await expect(searchForm.getByLabel("Level (optional)")).toHaveCount(0);
});

test("role suggestions have no WCAG AA violations or horizontal overflow at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/search");
  await page
    .getByRole("combobox", { name: "Roles you're looking for" })
    .fill("engineer");
  await expect(page.getByRole("listbox")).toBeVisible();

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBe(
    320,
  );
});

test("validation has no WCAG AA violations or horizontal overflow at 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/search");
  await page.getByRole("button", { name: "Search", exact: true }).click();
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
