import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";

const { fetchMock } = vi.hoisted(() => {
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
}));

const EMAIL = "candidate@example.com";
const EMAIL_REQUIRED = "Enter your email address.";
const EMAIL_INVALID = "Enter an email address like name@example.com.";
const UNREACHABLE =
  "Couldn’t reach BuzzScout. Check your connection and try again. What you typed is still here.";
const HINT = "We’ll send a reset link to this address if it has an account.";

const emailInput = () =>
  screen.getByLabelText<HTMLInputElement>("Email address");
const title = () => screen.getByRole("heading", { level: 1 });

function type(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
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

function respondAccepted() {
  respond(200, { status: true, message: "Check your email." });
}

async function requestLink(email = EMAIL) {
  type(emailInput(), email);
  submit();
  await screen.findByRole("heading", { level: 1, name: "Check your email" });
}

async function settle() {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
});

afterEach(() => {
  cleanup();
});

describe("ForgotPasswordForm", () => {
  it("starts with the title, lede and one email field with its hint", () => {
    const { container } = render(<ForgotPasswordForm />);

    expect(title().textContent).toBe("Reset your password");
    expect(
      screen.getByText("Enter the email address you signed up with."),
    ).toBeTruthy();
    expect(emailInput().value).toBe("");
    expect(emailInput().type).toBe("email");
    expect(emailInput().getAttribute("autocomplete")).toBe("email");
    expect(emailInput().getAttribute("inputmode")).toBe("email");
    expect(emailInput().getAttribute("autocapitalize")).toBe("none");
    expect(emailInput().getAttribute("spellcheck")).toBe("false");
    expect(description(emailInput())).toContain(HINT);
    expect(container.querySelectorAll("input")).toHaveLength(1);
    expect(container.querySelector("form")?.getAttribute("method")).toBe(
      "post",
    );
    expect(
      screen.getByRole("button", { name: "Send reset link" }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Back to sign in" })
        .getAttribute("href"),
    ).toBe("/sign-in");
    expect(alertText().trim()).toBe("");
  });

  it.each([
    ["", EMAIL_REQUIRED],
    ["sam@example", EMAIL_INVALID],
    ["not an address", EMAIL_INVALID],
  ])(
    "shows, announces and focuses the error for %j without sending",
    async (email, message) => {
      render(<ForgotPasswordForm />);
      type(emailInput(), email);
      submit();

      await waitFor(() => expect(document.activeElement).toBe(emailInput()));
      expect(emailInput().getAttribute("aria-invalid")).toBe("true");
      expect(description(emailInput())).toContain(message);
      expect(alertText().split(message)).toHaveLength(2);
      expect(emailInput().value).toBe(email);
      expect(sentRequests()).toEqual([]);

      type(emailInput(), "sam@");
      await waitFor(() =>
        expect(emailInput().getAttribute("aria-invalid")).not.toBe("true"),
      );
    },
  );

  it("asks for the reset link with a return address on this site", async () => {
    respondAccepted();
    render(<ForgotPasswordForm />);
    type(emailInput(), EMAIL);
    submit();

    await waitFor(() => expect(sentRequests()).toHaveLength(1));
    const [{ path, body }] = sentRequests();
    expect(path).toBe("/api/auth/request-password-reset");
    expect(body.email).toBe(EMAIL);
    const redirectTo = new URL(body.redirectTo);
    expect(redirectTo.origin).toBe(window.location.origin);
    expect(redirectTo.pathname).toBe("/reset-password");
    expect(redirectTo.search).toBe("");
  });

  it("stays readable and sends nothing twice while sending", async () => {
    render(<ForgotPasswordForm />);
    type(emailInput(), EMAIL);
    submit();

    const busy = await screen.findByRole("button", { name: "Sending…" });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.getAttribute("aria-disabled")).toBe("true");
    expect(busy.hasAttribute("disabled")).toBe(false);
    expect(emailInput().readOnly).toBe(true);
    expect(emailInput().disabled).toBe(false);

    const form = busy.closest("form");
    if (!form) throw new Error("The submit button is not inside a form.");
    fireEvent.click(busy);
    fireEvent.submit(form);
    await settle();
    expect(sentRequests()).toHaveLength(1);
  });

  it.each(["candidate@example.com", "nobody-registered@example.org"])(
    "replaces the form with the confirmation for %s and moves focus to the title",
    async (email) => {
      respondAccepted();
      const { container } = render(<ForgotPasswordForm />);
      await requestLink(email);

      expect(title().textContent).toBe("Check your email");
      await waitFor(() => expect(document.activeElement).toBe(title()));
      const panel = screen.getByRole("status");
      expect(panel.textContent).toContain(
        `If an account exists for ${email}, we’ve sent a link to reset its password. The link works once and expires in 1 hour.`,
      );
      expect(panel.textContent).toContain(
        "Nothing there? Check your spam folder. If you signed up with Google, you don’t have a password to reset. Continue with Google on the sign-in page instead.",
      );
      expect(container.querySelector("input")).toBeNull();
      expect(
        screen
          .getByRole("link", { name: "Back to sign in" })
          .getAttribute("href"),
      ).toBe("/sign-in");
    },
  );

  it("shows the same confirmation for every address apart from the address itself", async () => {
    respondAccepted();
    const confirmations: string[] = [];
    for (const email of [
      "candidate@example.com",
      "nobody-registered@example.org",
    ]) {
      render(<ForgotPasswordForm />);
      await requestLink(email);
      confirmations.push(
        (document.body.textContent ?? "").replaceAll(email, "ADDRESS"),
      );
      cleanup();
    }

    expect(confirmations[0]).toContain("ADDRESS");
    expect(confirmations[0]).toBe(confirmations[1]);
  });

  it("returns to the form with the address kept after Use a different email", async () => {
    respondAccepted();
    render(<ForgotPasswordForm />);
    await requestLink();

    fireEvent.click(
      screen.getByRole("button", { name: "Use a different email" }),
    );

    expect(title().textContent).toBe("Reset your password");
    expect(emailInput().value).toBe(EMAIL);
    expect(emailInput().readOnly).toBe(false);
    expect(screen.queryByRole("status")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Send reset link" }),
    ).toBeTruthy();
  });

  it.each([
    [
      429,
      "Too many attempts. Try again in 2 minutes.",
      { "Retry-After": "90" },
    ],
    [
      429,
      "Too many attempts. Try again in 10 minutes.",
      { "Retry-After": "600" },
    ],
    [500, UNREACHABLE, undefined],
    [503, UNREACHABLE, undefined],
  ])(
    "keeps the form and the address when the request fails with status %s",
    async (status, message, headers) => {
      respond(status, { code: "REFUSED", message: "Internal detail" }, headers);
      render(<ForgotPasswordForm />);
      type(emailInput(), EMAIL);
      submit();

      await waitFor(() => expect(alertText()).toContain(message));
      expect(document.body.textContent).not.toContain("Internal detail");
      expect(title().textContent).toBe("Reset your password");
      expect(emailInput().value).toBe(EMAIL);
      expect(emailInput().readOnly).toBe(false);
      expect(
        screen
          .getByRole("button", { name: "Send reset link" })
          .getAttribute("aria-busy"),
      ).not.toBe("true");
      expect(screen.queryByRole("status")).toBeNull();
    },
  );

  it("keeps the form and the address when the network is down", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<ForgotPasswordForm />);
    type(emailInput(), EMAIL);
    submit();

    await waitFor(() => expect(alertText()).toContain(UNREACHABLE));
    expect(title().textContent).toBe("Reset your password");
    expect(emailInput().value).toBe(EMAIL);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
