import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

const { fetchMock, replace } = vi.hoisted(() => {
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, replace: vi.fn() };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn() }),
}));

const TOKEN = "reset-token-from-the-emailed-link";
const NEW_PASSWORD = "replacement-battery-staple";
const PASSWORD_REQUIRED = "Enter a password.";
const PASSWORD_SHORT = "Use at least 8 characters.";
const PASSWORD_LONG = "Use no more than 128 characters.";
const LINK_EXPIRED =
  "This reset link has expired or has already been used. Request a new one to carry on.";
const UNREACHABLE =
  "Couldn’t reach BuzzScout. Check your connection and try again. What you typed is still here.";

const passwordInput = () =>
  screen.getByLabelText<HTMLInputElement>("New password");
const title = () => screen.getByRole("heading", { level: 1 });

function renderForm(
  props: { token?: string | null; hasLinkError?: boolean } = {},
) {
  const { token = TOKEN, hasLinkError = false } = props;
  return render(
    <ResetPasswordForm token={token} hasLinkError={hasLinkError} />,
  );
}

function type(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Set new password" }));
}

function alertText() {
  return screen
    .queryAllByRole("alert")
    .map((alert) => alert.textContent)
    .join(" ");
}

function description(element: HTMLElement) {
  return (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");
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

function respondInvalidToken() {
  respond(400, { code: "INVALID_TOKEN", message: "Invalid token" });
}

async function settle() {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

function expectExpiredPanel() {
  expect(title().textContent).toBe("This link has expired");
  expect(screen.getByText(LINK_EXPIRED)).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "Request a new link" })
      .getAttribute("href"),
  ).toBe("/forgot-password");
  expect(
    screen.getByRole("link", { name: "Back to sign in" }).getAttribute("href"),
  ).toBe("/sign-in");
  expect(screen.queryByLabelText("New password")).toBeNull();
  expect(screen.queryByRole("button", { name: "Set new password" })).toBeNull();
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
  replace.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("ResetPasswordForm", () => {
  it("starts with one new password field, its hint and a show toggle", () => {
    const { container } = renderForm();

    expect(title().textContent).toBe("Set a new password");
    expect(
      screen.getByText("Choose a password you don’t use anywhere else."),
    ).toBeTruthy();
    expect(passwordInput().value).toBe("");
    expect(passwordInput().type).toBe("password");
    expect(passwordInput().getAttribute("autocomplete")).toBe("new-password");
    expect(description(passwordInput())).toContain("Use 8 to 128 characters.");
    expect(container.querySelectorAll("input")).toHaveLength(1);
    expect(screen.queryByLabelText(/confirm/i)).toBeNull();
    expect(container.querySelector("form")?.getAttribute("method")).toBe(
      "post",
    );
    expect(container.innerHTML).not.toContain(TOKEN);
    expect(
      screen.getByRole("button", { name: "Set new password" }),
    ).toBeTruthy();
    expect(alertText().trim()).toBe("");

    type(passwordInput(), NEW_PASSWORD);
    const show = screen.getByRole("button", { name: "Show password" });
    expect(show.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(show);
    expect(passwordInput().type).toBe("text");
    expect(passwordInput().value).toBe(NEW_PASSWORD);
    expect(
      screen
        .getByRole("button", { name: "Hide password" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it.each([
    ["", PASSWORD_REQUIRED],
    ["1234567", PASSWORD_SHORT],
    ["p".repeat(129), PASSWORD_LONG],
  ])(
    "shows, announces and focuses the error for a %j password without sending",
    async (password, message) => {
      renderForm();
      type(passwordInput(), password);
      submit();

      await waitFor(() => expect(document.activeElement).toBe(passwordInput()));
      expect(passwordInput().getAttribute("aria-invalid")).toBe("true");
      expect(description(passwordInput())).toContain(message);
      expect(alertText().split(message)).toHaveLength(2);
      expect(sentRequests()).toEqual([]);
      expect(title().textContent).toBe("Set a new password");

      type(passwordInput(), "12345678");
      await waitFor(() =>
        expect(passwordInput().getAttribute("aria-invalid")).not.toBe("true"),
      );
    },
  );

  it.each(["12345678", "p".repeat(128)])(
    "sends the token with a password at the accepted limit %s",
    async (password) => {
      renderForm();
      type(passwordInput(), password);
      submit();

      await waitFor(() => expect(sentRequests()).toHaveLength(1));
      expect(sentRequests()[0]).toEqual({
        path: "/api/auth/reset-password",
        body: { newPassword: password, token: TOKEN },
      });
    },
  );

  it("stays readable and sends nothing twice while saving", async () => {
    renderForm();
    type(passwordInput(), NEW_PASSWORD);
    submit();

    const busy = await screen.findByRole("button", { name: "Saving…" });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.getAttribute("aria-disabled")).toBe("true");
    expect(busy.hasAttribute("disabled")).toBe(false);
    expect(passwordInput().readOnly).toBe(true);
    expect(passwordInput().disabled).toBe(false);

    const form = busy.closest("form");
    if (!form) throw new Error("The submit button is not inside a form.");
    fireEvent.click(busy);
    fireEvent.submit(form);
    await settle();
    expect(sentRequests()).toHaveLength(1);
  });

  it("confirms the change, points to sign in and does not sign the person in", async () => {
    respond(200, { status: true });
    const { container } = renderForm();
    type(passwordInput(), NEW_PASSWORD);
    submit();

    await screen.findByRole("heading", {
      level: 1,
      name: "Password changed",
    });
    await waitFor(() => expect(document.activeElement).toBe(title()));
    expect(screen.getByRole("status").textContent).toContain(
      "Your password has been changed. We’ve signed you out on other devices.",
    );
    expect(
      screen.getByRole("link", { name: "Sign in" }).getAttribute("href"),
    ).toBe("/sign-in");
    expect(screen.queryByLabelText("New password")).toBeNull();
    expect(container.innerHTML).not.toContain(NEW_PASSWORD);
    expect(container.innerHTML).not.toContain(TOKEN);
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    ["the token is missing", { token: null, hasLinkError: false }],
    ["the token is empty", { token: "", hasLinkError: false }],
    [
      "Better Auth reports an invalid link",
      { token: null, hasLinkError: true },
    ],
    ["a token arrives with a link error", { token: TOKEN, hasLinkError: true }],
  ])("shows the expired panel on arrival when %s", (_case, props) => {
    renderForm(props);

    expectExpiredPanel();
    expect(sentRequests()).toEqual([]);
  });

  it("replaces the form with the expired panel when the link is rejected on submit", async () => {
    respondInvalidToken();
    renderForm();
    type(passwordInput(), NEW_PASSWORD);
    submit();

    await screen.findByRole("heading", {
      level: 1,
      name: "This link has expired",
    });
    expectExpiredPanel();
    await waitFor(() => expect(document.activeElement).toBe(title()));
    expect(document.body.textContent).not.toContain("Invalid token");
    expect(document.body.innerHTML).not.toContain(NEW_PASSWORD);
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    [
      429,
      "Too many attempts. Try again in 3 minutes.",
      { "Retry-After": "180" },
    ],
    [500, UNREACHABLE, undefined],
    [503, UNREACHABLE, undefined],
  ])(
    "keeps the form and the typed password when saving fails with status %s",
    async (status, message, headers) => {
      respond(status, { code: "REFUSED", message: "Internal detail" }, headers);
      renderForm();
      type(passwordInput(), NEW_PASSWORD);
      submit();

      await waitFor(() => expect(alertText()).toContain(message));
      expect(document.body.textContent).not.toContain("Internal detail");
      expect(title().textContent).toBe("Set a new password");
      expect(passwordInput().value).toBe(NEW_PASSWORD);
      expect(passwordInput().readOnly).toBe(false);
      expect(
        screen
          .getByRole("button", { name: "Set new password" })
          .getAttribute("aria-busy"),
      ).not.toBe("true");
    },
  );

  it("keeps the form and the typed password when the network is down", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    renderForm();
    type(passwordInput(), NEW_PASSWORD);
    submit();

    await waitFor(() => expect(alertText()).toContain(UNREACHABLE));
    expect(title().textContent).toBe("Set a new password");
    expect(passwordInput().value).toBe(NEW_PASSWORD);
  });
});
