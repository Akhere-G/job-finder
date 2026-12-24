import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SavedSearchActions } from "@/components/searches/SavedSearchActions";
import {
  RUN_ID,
  SEARCH_ID,
  SEARCH_NAME,
  apiData,
  apiFailure,
  fetchMock,
  push,
  refresh,
  sentRequests,
  stubFetch,
} from "./saved-search-test-helpers";

vi.mock("next/navigation", async () => {
  const helpers = await import("./saved-search-test-helpers");
  return {
    useRouter: () => ({
      push: helpers.push,
      refresh: helpers.refresh,
      replace: vi.fn(),
      prefetch: vi.fn(),
    }),
  };
});

type Status = "active" | "paused" | "archived";

function renderActions(status: Status) {
  render(
    <SavedSearchActions
      searchId={SEARCH_ID}
      name={SEARCH_NAME}
      status={status}
    />,
  );
}

function press(name: RegExp | string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function runQueued(dispatchStatus: "sent" | "pending" = "sent") {
  return apiData(
    { searchRun: { id: RUN_ID, status: "pending" }, dispatchStatus },
    202,
  );
}

function runRead(status: string) {
  return apiData({ id: RUN_ID, status });
}

beforeEach(stubFetch);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("saved search actions", () => {
  it("offers the actions that fit each status", () => {
    renderActions("active");
    expect(screen.getByRole("button", { name: /Run now/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Pause/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Archive/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Delete/ })).toBeTruthy();
    cleanup();

    renderActions("paused");
    expect(screen.queryByRole("button", { name: /Run now/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Resume/ })).toBeTruthy();
    cleanup();

    renderActions("archived");
    expect(screen.getByRole("button", { name: /Restore/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Delete/ })).toBeTruthy();
  });

  it("offers only the quick actions on the list", () => {
    render(
      <SavedSearchActions
        searchId={SEARCH_ID}
        name={SEARCH_NAME}
        status="active"
        layout="list"
      />,
    );

    expect(screen.getByRole("button", { name: /Run now/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Pause/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Archive/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
  });

  it("shows a pending state while a queued run works and announces when results are ready", async () => {
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    fetchMock.mockResolvedValueOnce(runRead("complete"));
    renderActions("active");

    press(/Run now/);

    const [request] = sentRequests();
    expect(request).toMatchObject({
      path: `/api/saved-searches/${SEARCH_ID}/runs`,
      method: "POST",
    });
    expect(request.headers.get("Idempotency-Key")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain(
      "Updating your matches. You can check your previous results while you wait.",
    );
    expect(
      screen.getByRole("button", { name: /Running/ }).hasAttribute("disabled"),
    ).toBe(true);

    finish(runQueued());

    expect(await screen.findByText("Results are ready.")).toBeTruthy();
    expect(sentRequests()[1]).toMatchObject({
      path: `/api/saved-searches/${SEARCH_ID}/runs/${RUN_ID}`,
      method: "GET",
    });
    expect(refresh).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /Run now/ }).hasAttribute("disabled"),
    ).toBe(false);
  });

  it("announces a queued run that could not finish", async () => {
    fetchMock.mockResolvedValueOnce(runQueued());
    fetchMock.mockResolvedValueOnce(runRead("failed"));
    renderActions("active");

    press(/Run now/);

    expect(await screen.findByText(/couldn.t finish this run/i)).toBeTruthy();
  });

  it("offers a retry that resends the same run when it could not be queued", async () => {
    fetchMock.mockResolvedValueOnce(runQueued("pending"));
    renderActions("active");

    press(/Run now/);

    expect(await screen.findByText(/couldn.t start this run/i)).toBeTruthy();
    fetchMock.mockResolvedValueOnce(runQueued("sent"));
    fetchMock.mockResolvedValueOnce(runRead("complete"));
    press(/Try again/);

    expect(await screen.findByText("Results are ready.")).toBeTruthy();
    const [first, retry] = sentRequests();
    expect(retry.method).toBe("POST");
    expect(retry.headers.get("Idempotency-Key")).toBe(
      first.headers.get("Idempotency-Key"),
    );
  });

  it("announces the run limit and a failed request", async () => {
    fetchMock.mockResolvedValueOnce(apiFailure(429, "RATE_LIMITED"));
    renderActions("active");

    press(/Run now/);
    expect(
      await screen.findByText(/used Run now 10 times this hour/i),
    ).toBeTruthy();

    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    press(/Run now/);
    expect(await screen.findByText(/couldn.t reach BuzzScout/i)).toBeTruthy();
  });

  it.each([
    ["active", /Pause/, "paused", `${SEARCH_NAME} paused.`],
    ["paused", /Resume/, "active", `${SEARCH_NAME} resumed.`],
    ["active", /Archive/, "archived", `${SEARCH_NAME} archived.`],
    ["archived", /Restore/, "active", `${SEARCH_NAME} restored.`],
  ] as const)(
    "changes a %s search with %s",
    async (status, button, nextStatus, announcement) => {
      fetchMock.mockResolvedValue(
        apiData({ savedSearch: {}, searchRun: null }),
      );
      renderActions(status);

      press(button);

      expect(await screen.findByText(announcement)).toBeTruthy();
      expect(sentRequests()).toMatchObject([
        {
          path: `/api/saved-searches/${SEARCH_ID}`,
          method: "PATCH",
          body: { status: nextStatus },
        },
      ]);
      expect(refresh).toHaveBeenCalled();
    },
  );

  it("keeps the search and announces the error when a change fails", async () => {
    fetchMock.mockResolvedValue(apiFailure(503, "DATABASE_UNAVAILABLE"));
    renderActions("active");

    press(/Archive/);

    expect(await screen.findByText(/couldn.t archive/i)).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("asks before deleting and keeps the search when the person backs out", async () => {
    renderActions("archived");

    press(/Delete/);

    expect(screen.getByText(/can.t be undone/i)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    press("Keep it");
    expect(screen.queryByText(/can.t be undone/i)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes after confirmation and returns to the list", async () => {
    fetchMock.mockResolvedValue(apiData({ id: SEARCH_ID }));
    renderActions("archived");

    press(/Delete/);
    press("Delete search");

    await waitFor(() => expect(push).toHaveBeenCalledWith("/searches"));
    expect(sentRequests()).toMatchObject([
      { path: `/api/saved-searches/${SEARCH_ID}`, method: "DELETE" },
    ]);
  });
});
