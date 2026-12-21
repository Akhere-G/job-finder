import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AuthForm from "@/components/auth/AuthForm";
import { GOOGLE_LINK_REFUSAL } from "@/lib/auth/messages";

const { fetchMock, replace } = vi.hoisted(() => {
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, replace: vi.fn() };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn() }),
}));

type Mode = "sign-up" | "sign-in";

const EMAIL = "candidate@example.com";
const PASSWORD = "correct-horse-battery";
const DRAFT_KEY = "buzzscout:onboarding:v1";

const EMAIL_REQUIRED = "Enter your email address.";
const EMAIL_INVALID = "Enter an email address like name@example.com.";
const NEW_PASSWORD_REQUIRED = "Enter a password.";
const PASSWORD_REQUIRED = "Enter your password.";
const PASSWORD_SHORT = "Use at least 8 characters.";
const PASSWORD_LONG = "Use no more than 128 characters.";
const AGE_REQUIRED = "Confirm you are 16 or over to create an account.";
const WRONG_CREDENTIALS =
  "Email or password is incorrect. Check them and try again, or reset your password.";
const EMAIL_USED =
  "We couldn’t create an account with those details. If you already have one, sign in or reset your password.";
const GOOGLE_CANCELLED =
  "Google sign-in was cancelled. Try again, or use your email and password.";
const GOOGLE_FAILED =
  "Couldn’t sign you in with Google. Try again, or use your email and password.";
const UNREACHABLE =
  "Couldn’t reach BuzzScout. Check your connection and try again. What you typed is still here.";

const screens = {
  "sign-up": {
    submit: "Create account",
    busy: "Creating account…",
    endpoint: "/api/auth/sign-up/email",
  },
  "sign-in": {
    submit: "Sign in",
    busy: "Signing in…",
    endpoint: "/api/auth/sign-in/email",
  },
};

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

function renderForm(
  mode: Mode,
  {
    next = null,
    errorCode = null,
  }: { next?: string | null; errorCode?: string | null } = {},
) {
  return render(<AuthForm mode={mode} next={next} errorCode={errorCode} />);
}

const emailInput = () =>
  screen.getByLabelText<HTMLInputElement>("Email address");
const passwordInput = () => screen.getByLabelText<HTMLInputElement>("Password");
const ageBox = () =>
  screen.getByRole<HTMLInputElement>("checkbox", {
    name: /I confirm I am 16 or over/,
  });
const googleButton = () =>
  screen.getByRole("button", { name: "Continue with Google" });

function type(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

function fill(mode: Mode, email = EMAIL, password = PASSWORD) {
  type(emailInput(), email);
  type(passwordInput(), password);
  if (mode === "sign-up") fireEvent.click(ageBox());
}

function submit(mode: Mode) {
  fireEvent.click(screen.getByRole("button", { name: screens[mode].submit }));
}

function alertText() {
  return screen
    .queryAllByRole("alert")
    .map((alert) => alert.textContent)
    .join(" ");
}

function bannerWith(message: string) {
  const banner = screen
    .queryAllByRole("alert")
    .find((alert) => alert.textContent?.includes(message));
  if (!banner) throw new Error(`No alert says: ${message}`);
  return banner;
}

function description(element: HTMLElement) {
  return (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");
}

function linkTarget(link: HTMLElement) {
  const url = new URL(link.getAttribute("href") ?? "", "http://app.invalid");
  return { path: url.pathname, next: url.searchParams.get("next") };
}

function sentRequests() {
  const requests = [];
  for (const [input, init] of fetchMock.mock.calls) {
    const url = input instanceof Request ? input.url : String(input);
    const { pathname } = new URL(url, window.location.origin);
    if (pathname === "/api/auth/get-session") continue;
    requests.push({
      path: pathname,
      body: JSON.parse(String(init?.body ?? "{}")),
    });
  }
  return requests;
}

function respond(
  status: number,
  body: object,
  headers?: Record<string, string>,
) {
  fetchMock.mockImplementation(async () =>
    Response.json(body, { status, headers }),
  );
}

function respondWithSession() {
  respond(200, { token: "session-token", user: { id: "1", email: EMAIL } });
}

async function settle() {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
  replace.mockReset();
  vi.stubGlobal("localStorage", memoryStorage());
});

afterEach(() => {
  cleanup();
});

describe("AuthForm", () => {
  it("starts empty with the sign-up fields, age confirmation and privacy link", () => {
    renderForm("sign-up");

    expect(emailInput().value).toBe("");
    expect(emailInput().type).toBe("email");
    expect(emailInput().getAttribute("autocomplete")).toBe("email");
    expect(emailInput().getAttribute("inputmode")).toBe("email");
    expect(emailInput().getAttribute("autocapitalize")).toBe("none");
    expect(emailInput().getAttribute("spellcheck")).toBe("false");
    expect(passwordInput().type).toBe("password");
    expect(passwordInput().getAttribute("autocomplete")).toBe("new-password");
    expect(description(passwordInput())).toContain("Use 8 to 128 characters.");
    expect(ageBox().checked).toBe(false);
    const privacy = screen.getByRole("link", {
      name: /Privacy notice.*opens in a new tab/,
    });
    expect(privacy.getAttribute("href")).toBe("/privacy");
    expect(privacy.getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy();
    expect(googleButton()).toBeTruthy();
    expect(alertText().trim()).toBe("");
  });

  it("starts empty with the sign-in fields and a forgotten password link", () => {
    renderForm("sign-in");

    expect(emailInput().value).toBe("");
    expect(passwordInput().getAttribute("autocomplete")).toBe(
      "current-password",
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(
      screen
        .getByRole("link", { name: "Forgot your password?" })
        .getAttribute("href"),
    ).toBe("/forgot-password");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(googleButton()).toBeTruthy();
    expect(alertText().trim()).toBe("");
  });

  it.each([
    ["sign-up", "Sign in", "/sign-in", null],
    ["sign-up", "Sign in", "/sign-in", "/saved"],
    ["sign-in", "Create an account", "/sign-up", null],
    ["sign-in", "Create an account", "/sign-up", "/jobs?roles=QA&location=uk"],
  ] as const)(
    "links %s to its sibling screen (%s, %s) keeping next %s",
    (mode, name, path, next) => {
      renderForm(mode, { next });

      expect(linkTarget(screen.getByRole("link", { name }))).toEqual({
        path,
        next,
      });
    },
  );

  it.each(["sign-up", "sign-in"] as const)(
    "keeps the password out of the address if %s is submitted before scripts load",
    (mode) => {
      renderForm(mode);

      expect(passwordInput().closest("form")?.getAttribute("method")).toBe(
        "post",
      );
    },
  );

  it("shows and hides the typed password", () => {
    renderForm("sign-in");
    type(passwordInput(), PASSWORD);

    const show = screen.getByRole("button", { name: "Show password" });
    expect(show.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(show);

    expect(passwordInput().type).toBe("text");
    expect(passwordInput().value).toBe(PASSWORD);
    const hide = screen.getByRole("button", { name: "Hide password" });
    expect(hide.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(hide);
    expect(passwordInput().type).toBe("password");
  });

  it.each([
    {
      mode: "sign-up" as const,
      email: "",
      password: "",
      confirmed: false,
      errors: [EMAIL_REQUIRED, NEW_PASSWORD_REQUIRED, AGE_REQUIRED],
      focused: emailInput,
    },
    {
      mode: "sign-up" as const,
      email: "sam@example",
      password: "1234567",
      confirmed: true,
      errors: [EMAIL_INVALID, PASSWORD_SHORT],
      focused: emailInput,
    },
    {
      mode: "sign-up" as const,
      email: EMAIL,
      password: "p".repeat(129),
      confirmed: true,
      errors: [PASSWORD_LONG],
      focused: passwordInput,
    },
    {
      mode: "sign-up" as const,
      email: EMAIL,
      password: PASSWORD,
      confirmed: false,
      errors: [AGE_REQUIRED],
      focused: ageBox,
    },
    {
      mode: "sign-in" as const,
      email: "",
      password: "",
      confirmed: false,
      errors: [EMAIL_REQUIRED, PASSWORD_REQUIRED],
      focused: emailInput,
    },
    {
      mode: "sign-in" as const,
      email: "not-an-email",
      password: PASSWORD,
      confirmed: false,
      errors: [EMAIL_INVALID],
      focused: emailInput,
    },
  ])(
    "shows, announces and focuses $mode field errors $errors without sending",
    async ({ mode, email, password, confirmed, errors, focused }) => {
      renderForm(mode);
      type(emailInput(), email);
      type(passwordInput(), password);
      if (confirmed) fireEvent.click(ageBox());
      submit(mode);

      await waitFor(() => expect(document.activeElement).toBe(focused()));
      const fields = [emailInput(), passwordInput()];
      if (mode === "sign-up") fields.push(ageBox());
      const shown = fields
        .filter((field) => field.getAttribute("aria-invalid") === "true")
        .map(description)
        .join(" ");
      for (const message of errors) {
        expect(shown).toContain(message);
        expect(alertText().split(message)).toHaveLength(2);
      }
      expect(
        fields.filter((field) => field.getAttribute("aria-invalid") === "true"),
      ).toHaveLength(errors.length);
      expect(emailInput().value).toBe(email);
      expect(sentRequests()).toEqual([]);
    },
  );

  it("does not validate while typing and clears only the edited field's error", async () => {
    renderForm("sign-in");
    type(emailInput(), "sam@");
    await settle();
    expect(emailInput().getAttribute("aria-invalid")).not.toBe("true");

    type(emailInput(), "");
    submit("sign-in");
    await waitFor(() => expect(alertText()).toContain(EMAIL_REQUIRED));
    type(emailInput(), "sam@");

    await waitFor(() =>
      expect(emailInput().getAttribute("aria-invalid")).not.toBe("true"),
    );
    await settle();
    expect(alertText()).not.toContain(EMAIL_REQUIRED);
    expect(alertText()).not.toContain(EMAIL_INVALID);
    expect(passwordInput().getAttribute("aria-invalid")).toBe("true");
    expect(description(passwordInput())).toContain(PASSWORD_REQUIRED);
  });

  it.each([
    ["sign-up", "12345678", { name: "" }],
    ["sign-up", "p".repeat(128), { name: "" }],
    ["sign-in", "x", {}],
  ] as const)(
    "sends %s with a password at the accepted limit %s",
    async (mode, password, extra) => {
      renderForm(mode);
      fill(mode, EMAIL, password);
      submit(mode);

      await waitFor(() => expect(sentRequests()).toHaveLength(1));
      expect(sentRequests()[0].path).toBe(screens[mode].endpoint);
      expect(sentRequests()[0].body).toMatchObject({
        email: EMAIL,
        password,
        ...extra,
      });
    },
  );

  it.each(["sign-up", "sign-in"] as const)(
    "stays readable and sends nothing twice while %s is submitting",
    async (mode) => {
      renderForm(mode);
      fill(mode);
      submit(mode);

      const busy = await screen.findByRole("button", {
        name: screens[mode].busy,
      });
      expect(busy.getAttribute("aria-busy")).toBe("true");
      expect(busy.getAttribute("aria-disabled")).toBe("true");
      expect(busy.hasAttribute("disabled")).toBe(false);
      expect(emailInput().readOnly).toBe(true);
      expect(passwordInput().readOnly).toBe(true);
      expect(emailInput().disabled).toBe(false);
      expect(googleButton().getAttribute("aria-disabled")).toBe("true");

      const form = busy.closest("form");
      if (!form) throw new Error("The submit button is not inside a form.");
      fireEvent.click(busy);
      fireEvent.submit(form);
      fireEvent.click(googleButton());
      await settle();
      expect(sentRequests()).toHaveLength(1);
    },
  );

  it.each([
    ["sign-up", null, false, "/searches"],
    ["sign-up", null, true, "/onboarding/complete"],
    ["sign-in", null, false, "/searches"],
    ["sign-in", "/saved", true, "/saved"],
  ] as const)(
    "replaces %s with the success panel and redirects (next %s, draft %s) to %s",
    async (mode, next, hasDraft, destination) => {
      if (hasDraft) localStorage.setItem(DRAFT_KEY, "{}");
      respondWithSession();
      renderForm(mode, { next });
      fill(mode);
      submit(mode);

      const panel = await screen.findByRole("status");
      await waitFor(() => expect(replace).toHaveBeenCalledWith(destination));
      const title = mode === "sign-up" ? "Account created" : "Signed in";
      expect(panel.textContent).toContain(title);
      expect(panel.textContent).toContain("Taking you to your searches…");
      expect(
        panel.textContent?.includes(
          `We’ve sent a verification email to ${EMAIL}. You don’t need to verify it to carry on.`,
        ),
      ).toBe(mode === "sign-up");
      expect(
        within(panel)
          .getByRole("link", { name: "Continue" })
          .getAttribute("href"),
      ).toBe(destination);
      await waitFor(() =>
        expect(panel.contains(document.activeElement)).toBe(true),
      );
      expect(screen.queryByLabelText("Email address")).toBeNull();
      expect(
        screen.queryByRole("link", {
          name: mode === "sign-up" ? "Sign in" : "Create an account",
        }),
      ).toBeNull();
    },
  );

  it("treats unavailable browser storage as having no onboarding draft", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new DOMException("Storage is blocked", "SecurityError");
      },
    });
    respondWithSession();
    renderForm("sign-in");
    fill("sign-in");
    submit("sign-in");

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/searches"));
  });

  it("keeps the email, clears and focuses the password after wrong credentials", async () => {
    respond(401, {
      code: "INVALID_EMAIL_OR_PASSWORD",
      message: "Invalid email or password",
    });
    renderForm("sign-in");
    fill("sign-in");
    submit("sign-in");

    await waitFor(() => expect(alertText()).toContain(WRONG_CREDENTIALS));
    expect(
      within(bannerWith(WRONG_CREDENTIALS))
        .getByRole("link", { name: "reset your password" })
        .getAttribute("href"),
    ).toBe("/forgot-password");
    expect(emailInput().value).toBe(EMAIL);
    expect(passwordInput().value).toBe("");
    await waitFor(() => expect(document.activeElement).toBe(passwordInput()));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("offers sign in or reset without confirming the email is registered", async () => {
    respond(422, {
      code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
      message: "User already exists. Use another email.",
    });
    renderForm("sign-up");
    fill("sign-up");
    submit("sign-up");

    await waitFor(() => expect(alertText()).toContain(EMAIL_USED));
    const banner = within(bannerWith(EMAIL_USED));
    expect(linkTarget(banner.getByRole("link", { name: "sign in" })).path).toBe(
      "/sign-in",
    );
    expect(
      banner
        .getByRole("link", { name: "reset your password" })
        .getAttribute("href"),
    ).toBe("/forgot-password");
    expect(alertText()).not.toContain("User already exists");
    expect(emailInput().value).toBe(EMAIL);
    expect(passwordInput().value).toBe(PASSWORD);
    await waitFor(() => expect(document.activeElement).toBe(emailInput()));
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    ["sign-in", "60", "1 minute."],
    ["sign-up", "61", "2 minutes."],
    ["sign-in", "600", "10 minutes."],
  ] as const)(
    "shows the real wait when %s is limited for %s seconds",
    async (mode, retryAfter, wait) => {
      respond(
        429,
        { code: "RATE_LIMITED", message: "Too many attempts." },
        { "Retry-After": retryAfter },
      );
      renderForm(mode);
      fill(mode);
      submit(mode);

      await waitFor(() =>
        expect(alertText()).toContain(
          `Too many attempts. Try again in ${wait}`,
        ),
      );
      expect(emailInput().value).toBe(EMAIL);
      expect(passwordInput().value).toBe(PASSWORD);
    },
  );

  it.each([
    ["sign-up", 500],
    ["sign-up", null],
    ["sign-in", 503],
    ["sign-in", null],
  ] as const)(
    "keeps what was typed when %s fails with status %s",
    async (mode, status) => {
      if (status === null) {
        fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
      } else {
        respond(status, {
          code: "SERVER_FAILURE",
          message: "Internal detail that must not be shown",
        });
      }
      renderForm(mode);
      fill(mode);
      submit(mode);

      await waitFor(() => expect(alertText()).toContain(UNREACHABLE));
      expect(document.body.textContent).not.toContain("Internal detail");
      expect(emailInput().value).toBe(EMAIL);
      expect(passwordInput().value).toBe(PASSWORD);
      expect(emailInput().readOnly).toBe(false);
      expect(
        screen
          .getByRole("button", { name: screens[mode].submit })
          .getAttribute("aria-busy"),
      ).not.toBe("true");
      expect(replace).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["sign-up", "access_denied", GOOGLE_CANCELLED],
    ["sign-in", "access_denied", GOOGLE_CANCELLED],
    ["sign-in", "account_not_linked", GOOGLE_LINK_REFUSAL.message],
    ["sign-in", "signup_disabled", GOOGLE_FAILED],
    ["sign-up", "<img src=x onerror=alert('injected')>", GOOGLE_FAILED],
  ] as const)(
    "explains the %s Google error %s without rendering it",
    (mode, errorCode, message) => {
      const { container } = renderForm(mode, { errorCode });

      expect(alertText()).toContain(message);
      expect(container.textContent).not.toContain(errorCode);
      expect(container.innerHTML).not.toMatch(
        /access_denied|account_not_linked|signup_disabled|injected/,
      );
      expect(container.querySelector("img[src='x']")).toBeNull();
    },
  );

  it("requires the age confirmation before starting Google sign-up", async () => {
    renderForm("sign-up");
    fireEvent.click(googleButton());

    await waitFor(() => expect(document.activeElement).toBe(ageBox()));
    expect(ageBox().getAttribute("aria-invalid")).toBe("true");
    expect(description(ageBox())).toContain(AGE_REQUIRED);
    expect(alertText()).toContain(AGE_REQUIRED);
    expect(sentRequests()).toEqual([]);

    fireEvent.click(ageBox());
    await waitFor(() =>
      expect(ageBox().getAttribute("aria-invalid")).not.toBe("true"),
    );
    expect(alertText()).not.toContain(AGE_REQUIRED);
  });

  it.each([
    ["sign-up", null, false, "/searches", true],
    ["sign-up", null, true, "/onboarding/complete", true],
    ["sign-in", null, false, "/searches", undefined],
    ["sign-in", "/saved", true, "/saved", undefined],
  ] as const)(
    "starts Google from %s (next %s, draft %s) returning to %s",
    async (mode, next, hasDraft, callbackURL, requestSignUp) => {
      if (hasDraft) localStorage.setItem(DRAFT_KEY, "{}");
      respond(200, {
        url: "https://accounts.google.com/o/oauth2/v2/auth",
        redirect: false,
      });
      renderForm(mode, { next });
      if (mode === "sign-up") fireEvent.click(ageBox());
      fireEvent.click(googleButton());

      await waitFor(() => expect(sentRequests()).toHaveLength(1));
      const [{ path, body }] = sentRequests();
      expect(path).toBe("/api/auth/sign-in/social");
      expect(body).toMatchObject({ provider: "google", callbackURL });
      expect(body.requestSignUp).toBe(requestSignUp);
      const errorUrl = new URL(body.errorCallbackURL, "http://app.invalid");
      expect(errorUrl.pathname).toBe(`/${mode}`);
      expect(errorUrl.searchParams.get("next")).toBe(next);
    },
  );

  it.each([
    [429, "Too many attempts. Try again in 2 minutes."],
    [503, UNREACHABLE],
  ])(
    "reports a %s response when Google cannot be started",
    async (status, message) => {
      respond(
        status,
        { code: "REFUSED", message: "Refused" },
        { "Retry-After": "90" },
      );
      renderForm("sign-in");
      type(emailInput(), EMAIL);
      fireEvent.click(googleButton());

      await waitFor(() => expect(alertText()).toContain(message));
      expect(emailInput().value).toBe(EMAIL);
      expect(googleButton().getAttribute("aria-disabled")).not.toBe("true");
    },
  );

  it("makes the buttons usable again when the page returns from the back/forward cache", async () => {
    renderForm("sign-in");
    type(emailInput(), EMAIL);
    fireEvent.click(googleButton());
    await waitFor(() =>
      expect(googleButton().getAttribute("aria-disabled")).toBe("true"),
    );
    const submitButton = () => screen.getByRole("button", { name: "Sign in" });
    expect(submitButton().getAttribute("aria-disabled")).toBe("true");

    act(() => {
      window.dispatchEvent(
        new PageTransitionEvent("pageshow", { persisted: false }),
      );
    });
    expect(googleButton().getAttribute("aria-disabled")).toBe("true");
    expect(submitButton().getAttribute("aria-disabled")).toBe("true");

    act(() => {
      window.dispatchEvent(
        new PageTransitionEvent("pageshow", { persisted: true }),
      );
    });
    expect(googleButton().getAttribute("aria-disabled")).not.toBe("true");
    expect(submitButton().getAttribute("aria-disabled")).not.toBe("true");
    expect(submitButton().getAttribute("aria-busy")).not.toBe("true");
  });

  it("removes a server error banner when the next submit fails validation", async () => {
    respond(401, {
      code: "INVALID_EMAIL_OR_PASSWORD",
      message: "Invalid email or password",
    });
    renderForm("sign-in");
    fill("sign-in");
    submit("sign-in");
    await waitFor(() => expect(alertText()).toContain(WRONG_CREDENTIALS));

    submit("sign-in");

    await waitFor(() => expect(alertText()).toContain(PASSWORD_REQUIRED));
    expect(alertText()).not.toContain(WRONG_CREDENTIALS);
    expect(sentRequests()).toHaveLength(1);
  });

  it("shows the lede above the card until the success panel replaces the form", async () => {
    respondWithSession();
    const { container } = render(
      <AuthForm
        mode="sign-in"
        next={null}
        errorCode={null}
        lede="Welcome back."
      />,
    );

    const lede = screen.getByText("Welcome back.");
    expect(lede.tagName).toBe("P");
    expect(lede.className).toContain("mb-7");
    expect(lede.className).toContain("text-muted");
    const form = container.querySelector("form");
    if (!form) throw new Error("The form is not rendered.");
    expect(
      lede.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fill("sign-in");
    submit("sign-in");
    await screen.findByRole("status");

    expect(screen.queryByText("Welcome back.")).toBeNull();
  });
});
