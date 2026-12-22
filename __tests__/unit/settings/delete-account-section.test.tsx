import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DeleteAccountSection from "@/components/settings/DeleteAccountSection";

const { deleteUser, replace } = vi.hoisted(() => ({
  deleteUser: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("@/lib/auth/client", () => ({ authClient: { deleteUser } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn() }),
}));

const DRAFT_KEY = "buzzscout:onboarding:v1";
const PASSWORD = "correct-horse-battery";
const CONFIRM = "Delete my account";

function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
  return screen.getByRole("dialog", { name: "Delete your account?" });
}

function succeed() {
  deleteUser.mockResolvedValue({ data: { success: true }, error: null });
}

function fail(code: string) {
  deleteUser.mockResolvedValue({
    data: null,
    error: { code, message: "Failed", status: 400 },
  });
}

beforeEach(() => {
  deleteUser.mockReset();
  replace.mockReset();
  localStorage.clear();
  localStorage.setItem(DRAFT_KEY, "{}");
});
afterEach(cleanup);

describe("delete account section", () => {
  it("is a section of its own that opens nothing until asked", () => {
    render(<DeleteAccountSection hasPassword />);

    expect(
      screen.getByRole("heading", { name: "Delete account", level: 2 }),
    ).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens a dialog that lists what is deleted and says it cannot be undone", () => {
    render(<DeleteAccountSection hasPassword />);

    const dialog = openDialog();

    const listed = within(dialog)
      .getAllByRole("listitem")
      .map((item) => item.textContent?.toLowerCase() ?? "");
    for (const subject of [
      "profile",
      "saved searches",
      "applications",
      "sign-in",
      "activity",
    ]) {
      expect(listed.some((text) => text.includes(subject))).toBe(true);
    }
    expect(within(dialog).getByText(/cannot be undone/i)).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("closes without deleting on Cancel and on Escape, and returns focus to the button", () => {
    render(<DeleteAccountSection hasPassword />);
    const opener = screen.getByRole("button", { name: "Delete account" });

    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);

    fireEvent.keyDown(openDialog(), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("needs the password to be typed before it asks the server", async () => {
    render(<DeleteAccountSection hasPassword />);
    openDialog();

    fireEvent.click(screen.getByRole("button", { name: CONFIRM }));

    const field = screen.getByLabelText("Password");
    expect(
      await screen.findByText("Enter your password to confirm."),
    ).toBeTruthy();
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("deletes with the password, clears the local draft and shows the confirmation page", async () => {
    succeed();
    render(<DeleteAccountSection hasPassword />);
    openDialog();

    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: PASSWORD },
    });
    fireEvent.click(screen.getByRole("button", { name: CONFIRM }));

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/account-deleted"),
    );
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(deleteUser).toHaveBeenCalledWith({ password: PASSWORD });
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it("says the password is wrong and deletes and clears nothing", async () => {
    fail("INVALID_PASSWORD");
    render(<DeleteAccountSection hasPassword />);
    openDialog();

    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "wrong-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: CONFIRM }));

    expect(
      await screen.findByText("That password isn’t right. Try again."),
    ).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull();
  });

  it("does not ask for a password from a Google sign-in and deletes straight away", async () => {
    succeed();
    render(<DeleteAccountSection hasPassword={false} />);
    openDialog();

    expect(screen.queryByLabelText("Password")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: CONFIRM }));

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/account-deleted"),
    );
    expect(deleteUser).toHaveBeenCalledWith({});
  });

  it("asks for a fresh sign-in when the session is too old, and keeps the account", async () => {
    fail("SESSION_EXPIRED");
    render(<DeleteAccountSection hasPassword={false} />);
    openDialog();

    fireEvent.click(screen.getByRole("button", { name: CONFIRM }));

    const link = await screen.findByRole("link", { name: "Sign in again" });
    expect(link.getAttribute("href")).toMatch(/^\/sign-in\?next=.*settings/);
    expect(replace).not.toHaveBeenCalled();
    expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull();
  });

  it.each([
    ["the server fails", () => fail("INTERNAL_SERVER_ERROR")],
    [
      "the request cannot be sent",
      () => deleteUser.mockRejectedValue(new TypeError("offline")),
    ],
  ])(
    "says it could not delete when %s, and keeps everything",
    async (_name, arrange) => {
      arrange();
      render(<DeleteAccountSection hasPassword={false} />);
      openDialog();

      fireEvent.click(screen.getByRole("button", { name: CONFIRM }));

      expect(
        await screen.findByText("Couldn’t delete your account. Try again."),
      ).toBeTruthy();
      expect(replace).not.toHaveBeenCalled();
      expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull();
      expect(
        (screen.getByRole("button", { name: CONFIRM }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    },
  );
});
