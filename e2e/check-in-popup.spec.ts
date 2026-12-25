import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const password = "correct-horse-battery";
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const DAY_MS = 24 * 60 * 60 * 1000;
const companyId = randomUUID();
const jobs = [
  { title: "Backend Engineer", status: "applied", days: 16 },
  { title: "Platform Engineer", status: "interviewing", days: 12 },
  { title: "Data Engineer", status: "applied", days: 21 },
];

test.beforeEach(() => {
  test.skip(
    !process.env.E2E_DATABASE_URL,
    "Requires the isolated Playwright database.",
  );
});

async function signUp(page: Page, baseURL: string | undefined) {
  const response = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: {
      email: `check-in-${randomUUID()}@example.com`,
      password,
      name: "",
    },
  });
  expect(response.ok()).toBe(true);
}

async function stubCheckIns(page: Page) {
  const checkIns = jobs.map(({ title, status, days }) => ({
    jobId: randomUUID(),
    title,
    company: { id: companyId, name: "Acme" },
    status,
    statusChangedAt: new Date(Date.now() - days * DAY_MS).toISOString(),
  }));
  await page.route("**/api/check-ins", (route) =>
    route.fulfill({ json: { data: { checkIns }, meta: { requestId: "e2e" } } }),
  );
  await page.route("**/api/check-ins/answers", (route) =>
    route.fulfill({
      json: { data: { application: {} }, meta: { requestId: "e2e" } },
    }),
  );
}

test("a signed-in person answers three check-ins by keyboard and sees the final card", async ({
  page,
  baseURL,
}) => {
  await signUp(page, baseURL);
  await stubCheckIns(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/applications");

  const dialog = page.getByRole("dialog", { name: "Quick check-in" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("1 of 3")).toBeVisible();
  const accessibility = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .withTags(wcagTags)
    .analyze();
  expect(accessibility.violations).toEqual([]);

  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("status").filter({ hasText: "Hot honey!" }),
  ).toBeAttached();
  await expect(dialog.getByText("2 of 3")).toBeVisible();
  await dialog
    .getByRole("button", { name: "Still interviewing" })
    .press("Enter");
  await expect(dialog.getByText("3 of 3")).toBeVisible();
  await dialog.getByRole("button", { name: "No news yet" }).press("Enter");

  await expect(
    dialog.getByRole("heading", { name: "All caught up. Sweet!" }),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
});
