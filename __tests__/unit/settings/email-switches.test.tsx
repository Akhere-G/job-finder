import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EmailDigestsSetting from "@/components/settings/EmailDigestsSetting";


const fetchMock = vi.fn<typeof fetch>();

function respondWith(status: number, body: unknown) {
  let resolve: (response: Response) => void = () => undefined;
  fetchMock.mockImplementationOnce(
    () =>
      new Promise<Response>((done) => {
        resolve = done;
      }),
  );
  return () => resolve(Response.json(body, { status }));
}

function settings(emailDigestsEnabled: boolean) {
  return {
    data: { settings: { emailDigestsEnabled, emailVerified: true } },
    meta: { requestId: "r" },
  };
}

function requestBody(): unknown {
  const init = fetchMock.mock.calls[0]?.[1];
  return JSON.parse(typeof init?.body === "string" ? init.body : "null");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("email digests setting", () => {
  it("shows digests on only after the server confirms the change", async () => {
    render(<EmailDigestsSetting initialEnabled={false} emailVerified />);
    const toggle = screen.getByRole<HTMLInputElement>("checkbox", {
      name: "Email digests",
    });
    const finish = respondWith(200, settings(true));

    fireEvent.click(toggle);

    expect(toggle.checked).toBe(false);
    expect(toggle.disabled).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/settings");
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("PATCH");
    expect(requestBody()).toEqual({ emailDigestsEnabled: true });

    finish();

    await waitFor(() => expect(toggle.checked).toBe(true));
    expect(screen.getByRole("status").textContent).toBe(
      "Email digests are on.",
    );
  });

  it("keeps digests off and explains when the email is not verified", async () => {
    render(<EmailDigestsSetting initialEnabled={false} emailVerified />);
    const toggle = screen.getByRole<HTMLInputElement>("checkbox", {
      name: "Email digests",
    });
    const finish = respondWith(409, {
      error: { code: "EMAIL_NOT_VERIFIED", message: "Verify" },
      meta: { requestId: "r" },
    });

    fireEvent.click(toggle);
    finish();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(
        "Verify your email address before turning on email digests.",
      ),
    );
    expect(toggle.checked).toBe(false);
    expect(toggle.disabled).toBe(false);
  });

  it("cannot be turned on before the email is verified", () => {
    render(
      <EmailDigestsSetting initialEnabled={false} emailVerified={false} />,
    );

    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: "Email digests" })
        .disabled,
    ).toBe(true);
    expect(
      screen.getByText("Verify your email address to turn on email digests."),
    ).toBeTruthy();
  });
});
