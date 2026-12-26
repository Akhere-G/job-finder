import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import AccountMenu from "@/app/AccountMenu";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/auth/client", () => ({
  authClient: { signOut: vi.fn() },
}));

const EMAIL = "candidate@example.com";
const UNREAD_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";
const READ_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e52";
const fetchMock = vi.fn<typeof fetch>();

type Entry = {
  id: string;
  digestDate: string;
  jobCount: number;
  readAt: string | null;
};

function entry(overrides: Partial<Entry> = {}) {
  return {
    id: UNREAD_ID,
    digestDate: "2026-12-24",
    jobCount: 6,
    deliveryStatus: "sent",
    readAt: null,
    createdAt: "2026-12-24T06:00:00.000Z",
    ...overrides,
  };
}

function listResponse(entries: ReturnType<typeof entry>[]) {
  return new Response(
    JSON.stringify({
      data: { notifications: entries },
      meta: { requestId: "r" },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function failure() {
  return new Response(
    JSON.stringify({ error: { code: "DATABASE_UNAVAILABLE" } }),
    { status: 503, headers: { "Content-Type": "application/json" } },
  );
}

function openMenu(name: RegExp | string = /^Account menu/) {
  const trigger = screen.getByRole("button", { name });
  fireEvent.click(trigger);
  const popup = document.getElementById(
    trigger.getAttribute("aria-controls") ?? "",
  );
  if (!popup) throw new Error("menu did not open");
  return { trigger, popup: within(popup) };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("the avatar names the unread count and the menu lists the newest notifications", async () => {
  fetchMock.mockResolvedValue(
    listResponse([
      entry(),
      entry({
        id: READ_ID,
        digestDate: "2026-12-23",
        jobCount: 1,
        readAt: "2026-12-23T08:00:00.000Z",
      }),
    ]),
  );
  render(<AccountMenu email={EMAIL} />);

  const trigger = await screen.findByRole("button", {
    name: "Account menu, 1 unread notification",
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/notifications",
    expect.anything(),
  );

  const { popup } = openMenu();
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(popup.getByRole("heading", { name: "Notifications" })).toBeTruthy();
  const unread = popup.getByRole("link", { name: /6 new jobs for you/ });
  expect(unread.getAttribute("href")).toBe("/jobs");
  expect(unread.textContent).toContain("Unread");
  expect(unread.textContent).toContain("Thu 24 Dec");
  const read = popup.getByRole("link", { name: /1 new job for you/ });
  expect(read.textContent).not.toContain("Unread");
  expect(popup.getByRole("link", { name: "Profile" })).toBeTruthy();
});

test("opening an unread notification marks it read and clears the count", async () => {
  fetchMock.mockResolvedValueOnce(listResponse([entry()]));
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ data: {} }), { status: 200 }),
  );
  render(<AccountMenu email={EMAIL} />);
  await screen.findByRole("button", {
    name: "Account menu, 1 unread notification",
  });
  const { popup } = openMenu();

  fireEvent.click(popup.getByRole("link", { name: /6 new jobs for you/ }));

  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/notifications/${UNREAD_ID}`,
      expect.objectContaining({ method: "PATCH" }),
    ),
  );
  expect(
    await screen.findByRole("button", { name: "Account menu" }),
  ).toBeTruthy();
});

test("with no notifications the menu says so", async () => {
  fetchMock.mockResolvedValue(listResponse([]));
  render(<AccountMenu email={EMAIL} />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());

  const { popup } = openMenu("Account menu");

  expect(await popup.findByText("No notifications yet.")).toBeTruthy();
});

test("a failed load offers Try again, which loads the list again", async () => {
  fetchMock.mockResolvedValueOnce(failure());
  fetchMock.mockResolvedValueOnce(listResponse([entry()]));
  render(<AccountMenu email={EMAIL} />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const { popup } = openMenu("Account menu");

  expect(
    await popup.findByText("Couldn’t load your notifications."),
  ).toBeTruthy();
  fireEvent.click(popup.getByRole("button", { name: "Try again" }));

  expect(
    await popup.findByRole("link", { name: /6 new jobs for you/ }),
  ).toBeTruthy();
});

test("the menu shows a loading note while the list is on its way", () => {
  fetchMock.mockReturnValue(new Promise<Response>(() => {}));
  render(<AccountMenu email={EMAIL} />);

  const { popup } = openMenu("Account menu");

  expect(popup.getByRole("status").textContent).toBe("Loading notifications…");
});
