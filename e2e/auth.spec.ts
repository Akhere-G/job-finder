import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const signUpLede =
  "Get matched jobs every day and track the roles you apply for. Searching never needs an account.";

const pages = [
  {
    path: "/sign-up",
    title: "Create your account",
    lede: signUpLede,
    sibling: "Sign in",
    siblingPath: "/sign-in",
    next: null,
  },
  {
    path: "/sign-up?next=/profile/setup",
    title: "Create your account",
    lede: "Create an account to set up your profile.",
    sibling: "Sign in",
    siblingPath: "/sign-in",
    next: "/profile/setup",
  },
  {
    path: "/sign-in",
    title: "Sign in",
    lede: "Welcome back.",
    sibling: "Create an account",
    siblingPath: "/sign-up",
    next: null,
  },
  {
    path: "/sign-in?next=/saved",
    title: "Sign in",
    lede: "Sign in to continue.",
    sibling: "Create an account",
    siblingPath: "/sign-up",
    next: "/saved",
  },
  {
    path: "/sign-in?next=https%3A%2F%2Fevil.example%2Fsteal",
    title: "Sign in",
    lede: "Welcome back.",
    sibling: "Create an account",
    siblingPath: "/sign-up",
    next: null,
  },
  {
    path: "/sign-up?next=%2F%2Fevil.example",
    title: "Create your account",
    lede: signUpLede,
    sibling: "Sign in",
    siblingPath: "/sign-in",
    next: null,
  },
];

for (const expected of pages) {
  test(`shows the title, lede and safe sibling link for ${expected.path}`, async ({
    page,
  }) => {
    await page.goto(expected.path);
    const main = page.getByRole("main");

    await expect(main.getByRole("heading", { level: 1 })).toHaveText(
      expected.title,
    );
    await expect(main.getByText(expected.lede, { exact: true })).toBeVisible();
    await expect(page).toHaveTitle(`${expected.title} | BuzzScout`);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
      "content",
      /noindex/,
    );
    const href = await main
      .getByRole("link", { name: expected.sibling, exact: true })
      .getAttribute("href");
    const target = new URL(href ?? "", page.url());
    expect(target.pathname).toBe(expected.siblingPath);
    expect(target.searchParams.get("next")).toBe(expected.next);
  });
}

test("never shows the raw error value from the address", async ({ page }) => {
  await page.goto("/sign-in?error=Call%200800%20to%20unlock%20your%20account");
  const main = page.getByRole("main");

  await expect(
    main.getByText("Couldn’t sign you in with Google.", { exact: false }),
  ).toBeVisible();
  expect(await main.innerText()).not.toContain("0800");
});

function formStops(page: Page, mode: "sign-up" | "sign-in") {
  const main = page.getByRole("main");
  const fields = [
    page.getByLabel("Email address", { exact: true }),
    page.getByLabel("Password", { exact: true }),
    main.getByRole("button", { name: /^(Show|Hide) password$/ }),
  ];
  const google = main.getByRole("button", { name: "Continue with Google" });
  if (mode === "sign-up") {
    return [
      ...fields,
      main.getByRole("checkbox", { name: /I confirm I am 16 or over/ }),
      main.getByRole("link", { name: /Privacy notice/ }),
      main.getByRole("button", { name: "Create account" }),
      google,
      main.getByRole("link", { name: "Sign in", exact: true }),
    ];
  }
  return [
    ...fields,
    main.getByRole("link", { name: "Forgot your password?" }),
    main.getByRole("button", { name: "Sign in", exact: true }),
    google,
    main.getByRole("link", { name: "Create an account" }),
  ];
}

for (const mode of ["sign-up", "sign-in"] as const) {
  test(`the ${mode} form works with the keyboard only`, async ({
    browserName,
    page,
  }) => {
    const modifier =
      browserName === "webkit" && process.platform === "darwin" ? "Alt+" : "";
    await page.goto(`/${mode}`);
    const stops = formStops(page, mode);
    const [email, password, toggle] = stops;
    await expect(email).toBeVisible();

    await page.keyboard.press(`${modifier}Tab`);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    for (const stop of stops) {
      await page.keyboard.press(`${modifier}Tab`);
      await expect(stop).toBeFocused();
      if (stop === toggle) {
        await page.keyboard.press("Space");
        await expect(password).toHaveAttribute("type", "text");
        await expect(toggle).toHaveAttribute("aria-pressed", "true");
      }
    }

    await page.keyboard.press(`${modifier}Shift+Tab`);
    await page.keyboard.press(`${modifier}Shift+Tab`);
    await page.keyboard.press("Enter");
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute("aria-invalid", "true");

    if (mode === "sign-up") {
      const age = page.getByRole("checkbox", { name: /16 or over/ });
      await age.focus();
      await page.keyboard.press("Space");
      await expect(age).toBeChecked();
    }
  });

  test(`${mode} errors have no WCAG AA violations or overflow at 320 px`, async ({
    page,
  }) => {
    async function expectAccessibleWithoutOverflow() {
      const accessibility = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(accessibility.violations).toEqual([]);
      expect(
        await page.locator("html").evaluate((html) => html.scrollWidth),
      ).toBe(320);
    }

    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(`/${mode}?error=access_denied`);
    const main = page.getByRole("main");
    await expect(
      main.getByText("Google sign-in was cancelled.", { exact: false }),
    ).toBeVisible();
    await expectAccessibleWithoutOverflow();

    await main
      .getByRole("button", {
        name: mode === "sign-up" ? "Create account" : "Sign in",
        exact: true,
      })
      .click();
    await expect(page.getByLabel("Email address")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(
      main.getByText("Google sign-in was cancelled.", { exact: false }),
    ).toHaveCount(0);
    await expectAccessibleWithoutOverflow();
  });
}
