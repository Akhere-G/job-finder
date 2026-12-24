import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NotificationList, {
  type NotificationItem,
} from "@/components/notifications/NotificationList";

const NOTIFICATION_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";
const fetchMock = vi.fn<typeof fetch>();

function item(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: NOTIFICATION_ID,
    savedSearchId: "7b2e1d7f-4a1b-4e4f-8b66-9e4c1e2d8b02",
    searchName: "Backend roles",
    digestDate: "2026-12-20",
    jobCount: 2,
    deliveryStatus: "sent",
    readAt: null,
    ...overrides,
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("notification list", () => {
  it("shows the digest history and marks an unread digest read", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: { id: NOTIFICATION_ID },
        meta: { requestId: "r" },
      }),
    );
    render(<NotificationList notifications={[item()]} />);

    expect(screen.getByText("Backend roles")).toBeTruthy();
    expect(screen.getByText("2 new roles")).toBeTruthy();
    expect(screen.getByText("Emailed")).toBeTruthy();
    expect(screen.getByText("Unread")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Mark Backend roles digest as read" }),
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `/api/notifications/${NOTIFICATION_ID}`,
    );
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("PATCH");
    await waitFor(() => expect(screen.queryByText("Unread")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe("Marked as read.");
  });

  it("keeps the digest unread and says so when marking fails", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "DATABASE_UNAVAILABLE", message: "Down" } },
        { status: 503 },
      ),
    );
    render(<NotificationList notifications={[item()]} />);

    fireEvent.click(screen.getByRole("button", { name: /as read/ }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(
        "That digest could not be marked as read. Try again.",
      ),
    );
    expect(screen.getByText("Unread")).toBeTruthy();
  });

  it("explains how to get digests when there are none", () => {
    render(<NotificationList notifications={[]} />);

    expect(
      screen.getByRole("heading", { name: "No notifications yet." }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Settings" }).getAttribute("href"),
    ).toBe("/settings");
  });
});
