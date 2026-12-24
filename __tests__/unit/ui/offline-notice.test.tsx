import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineNotice } from "@/components/OfflineNotice";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function goOffline() {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  window.dispatchEvent(new Event("offline"));
}

describe("offline notice", () => {
  it("stays silent while online", () => {
    render(<OfflineNotice message="You're offline." />);

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says the person is offline and offers a retry until they reconnect", () => {
    render(
      <OfflineNotice message="You're offline. Reconnect to load results — your search is kept." />,
    );

    act(goOffline);

    expect(screen.getByRole("alert").textContent).toContain(
      "You're offline. Reconnect to load results — your search is kept.",
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();

    act(() => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
      window.dispatchEvent(new Event("online"));
    });

    expect(screen.queryByRole("alert")).toBeNull();
  });
});
