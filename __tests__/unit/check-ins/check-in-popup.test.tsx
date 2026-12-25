import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECK_IN_REACTION_MS,
  CHECK_IN_SLIDE_MS,
  CheckInPopup,
} from "@/components/check-ins/CheckInPopup";

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_JOB = "10000000-0000-4000-8000-000000000001";
const SECOND_JOB = "10000000-0000-4000-8000-000000000002";
const COMPANY_ID = "10000000-0000-4000-8000-000000000009";

const fetchMock = vi.fn<typeof fetch>();

function checkIn(jobId: string, title: string, status: string, days: number) {
  return {
    jobId,
    title,
    company: { id: COMPANY_ID, name: "Acme" },
    status,
    statusChangedAt: new Date(Date.now() - days * DAY_MS).toISOString(),
  };
}

function ok(data: object) {
  return Response.json({ data, meta: { requestId: "r" } });
}

function failure() {
  return Response.json(
    { error: { code: "DATABASE_UNAVAILABLE" }, meta: { requestId: "r" } },
    { status: 503 },
  );
}

function stubCheckIns(items: object[]) {
  fetchMock.mockImplementation(async (input) => {
    const path = String(input);
    if (path.endsWith("/api/check-ins")) return ok({ checkIns: items });
    if (path.endsWith("/snooze")) return ok({ checkInDueAt: "x" });
    return ok({ application: {} });
  });
}

function calls(suffix: string) {
  return fetchMock.mock.calls.filter(([input]) =>
    String(input).endsWith(suffix),
  );
}

async function passReaction() {
  await act(async () => {
    vi.advanceTimersByTime(CHECK_IN_REACTION_MS + CHECK_IN_SLIDE_MS);
  });
  await act(async () => {
    vi.advanceTimersByTime(CHECK_IN_SLIDE_MS);
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("check-in popup", () => {
  it("shows nothing when there is nothing to ask about", async () => {
    stubCheckIns([]);
    render(<CheckInPopup />);

    await waitFor(() => expect(calls("/api/check-ins")).toHaveLength(1));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks about one job at a time, replies, and ends all caught up", async () => {
    stubCheckIns([
      checkIn(FIRST_JOB, "Backend Engineer", "applied", 16),
      checkIn(SECOND_JOB, "Platform Engineer", "interviewing", 12),
    ]);
    render(<CheckInPopup />);

    const dialog = await screen.findByRole("dialog", {
      name: "Quick check-in",
    });
    expect(dialog).toBeTruthy();
    expect(screen.getByText("1 of 2")).toBeTruthy();
    expect(screen.getByText(/You applied 16 days ago\./)).toBeTruthy();
    const first = screen.getByRole("button", { name: "I got an interview" });
    expect(document.activeElement).toBe(first);

    vi.useFakeTimers();
    fireEvent.click(first);
    await act(async () => {});

    expect(screen.getByRole("status").textContent).toContain(
      "Hot honey! That’s great news.",
    );
    expect(JSON.parse(String(calls("/answers")[0][1]?.body))).toEqual({
      jobId: FIRST_JOB,
      answer: "interview",
    });

    await passReaction();
    expect(screen.getByText("2 of 2")).toBeTruthy();
    expect(
      screen.getByText(/You’ve been interviewing for 12 days\./),
    ).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "I got the job" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Still interviewing" }));
    await act(async () => {});
    await passReaction();

    expect(
      screen.getByRole("heading", { name: "All caught up. Sweet!" }),
    ).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(
      "All caught up. Sweet!",
    );
    expect(screen.queryByRole("button", { name: "Ask me later" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls("/snooze")).toHaveLength(0);
  });

  it("keeps the card and says so when an answer fails", async () => {
    stubCheckIns([checkIn(FIRST_JOB, "Backend Engineer", "applied", 20)]);
    render(<CheckInPopup />);
    await screen.findByRole("dialog");
    fetchMock.mockResolvedValueOnce(failure());

    fireEvent.click(screen.getByRole("button", { name: "They said no" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(
      /couldn’t save/,
    );
    expect(screen.getByRole("button", { name: "They said no" })).toBeTruthy();
    expect(screen.getByText("1 of 1")).toBeTruthy();
  });

  it("snoozes when the person asks later, closes it or presses Escape", async () => {
    stubCheckIns([checkIn(FIRST_JOB, "Backend Engineer", "applied", 20)]);
    const { unmount } = render(<CheckInPopup />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Ask me later" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();

    render(<CheckInPopup />);
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();

    render(<CheckInPopup />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Close check-in" }),
    );

    await waitFor(() => expect(calls("/snooze")).toHaveLength(3));
  });

  it("waits while the saved jobs import offer is due", async () => {
    window.localStorage.setItem(
      "buzzscout:saved-jobs:v1",
      JSON.stringify({
        version: 1,
        jobs: [
          {
            jobId: FIRST_JOB,
            title: "Backend Engineer",
            employerName: "Acme",
            savedAt: "2026-12-20T10:00:00.000Z",
          },
        ],
      }),
    );
    stubCheckIns([checkIn(FIRST_JOB, "Backend Engineer", "applied", 20)]);
    render(<CheckInPopup />);

    await act(async () => {});
    expect(calls("/api/check-ins")).toHaveLength(0);
  });
});
