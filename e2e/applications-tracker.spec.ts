import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { bestTitle, employerName } from "./seed-database";

const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MOBILE_WIDTH = 320;
const resultsQuery = new URLSearchParams({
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

async function signUpAndSaveJob(page: Page, baseURL: string | undefined) {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: {
      email: `tracker-${randomUUID()}@example.com`,
      password,
      name: "",
    },
  });
  expect(response.ok()).toBe(true);
  await page.goto(`/search?${resultsQuery}`);
  const save = page.getByRole("button", {
    name: `Save ${bestTitle} at ${employerName}`,
  });
  await save.press("Enter");
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await expect(save).toHaveText("Saved");
  await expect(
    page.getByRole("status").filter({ hasText: `${bestTitle} saved.` }),
  ).toBeAttached();
}

function statusSelect(page: Page) {
  return page.getByRole("combobox", {
    name: `Application status for ${bestTitle} at ${employerName}`,
  });
}

test("a signed-in person sets a status, filters by it and undoes a change", async ({
  page,
  baseURL,
}) => {
  await signUpAndSaveJob(page, baseURL);

  await page.goto("/applications");
  await expect(
    page.getByRole("heading", { name: "Applications", level: 1 }),
  ).toBeVisible();
  const table = page.getByRole("list", { name: "Tracked jobs" });
  await expect(table.getByRole("link", { name: bestTitle })).toBeVisible();
  await expect(statusSelect(page)).toHaveValue("saved");

  await statusSelect(page).selectOption("applied");
  await expect(page.getByText("Status updated to Applied.")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Filter by status" })
    .getByRole("link", { name: /^Applied \d+$/ })
    .click();
  await expect(page).toHaveURL(/\/applications\?status=applied$/);
  await expect(table.getByRole("link", { name: bestTitle })).toBeVisible();

  await statusSelect(page).selectOption("interviewing");
  await expect(page.getByText("Status updated to Interviewing.")).toBeVisible();
  await page
    .getByRole("button", {
      name: `Undo status change for ${bestTitle} at ${employerName}`,
    })
    .press("Enter");
  await expect(statusSelect(page)).toHaveValue("applied");
  await expect(page.getByText("Status restored to Applied.")).toBeVisible();

  await page.reload();
  await expect(statusSelect(page)).toHaveValue("applied");

  await page
    .getByRole("button", {
      name: `More actions for ${bestTitle} at ${employerName}`,
    })
    .press("Enter");
  await page
    .getByRole("menuitem", { name: "Remove from Applications" })
    .press("Enter");
  await expect(table).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).press("Enter");
  await expect(table.getByRole("link", { name: bestTitle })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Filter by status" })
    .getByRole("link", { name: /^Withdrew \d+$/ })
    .click();
  await expect(page).toHaveURL(/status=withdrew$/);
  await expect(
    page.getByRole("heading", { name: "No jobs marked Withdrew." }),
  ).toBeVisible();
});

test("the tracker has no accessibility violations on a narrow and a wide screen", async ({
  page,
  baseURL,
}) => {
  await signUpAndSaveJob(page, baseURL);

  for (const width of [MOBILE_WIDTH, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/applications");
    await expect(page.getByRole("link", { name: bestTitle })).toBeVisible();
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const accessibility = await new AxeBuilder({ page })
      .withTags(wcagTags)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  }
});

test("a person with nothing tracked sees the empty state", async ({
  page,
  baseURL,
}) => {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: {
      email: `tracker-empty-${randomUUID()}@example.com`,
      password,
      name: "",
    },
  });
  expect(response.ok()).toBe(true);

  await page.goto("/applications");

  await expect(
    page.getByRole("heading", { name: "Nothing tracked yet" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Search jobs" })).toBeVisible();
  const accessibility = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();
  expect(accessibility.violations).toEqual([]);
});
