import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationTracker } from "@/components/applications/ApplicationTracker";
import type { SavedApplication } from "@/components/applications/application-requests";
import type { TrackerFilter } from "@/lib/applications/tracker-filter";
import type { TrackedApplicationCounts } from "@/lib/domain/tracked-application-counts";
import {
  COMPANY_ID,
  EMPLOYER,
  JOB_ID,
  TITLE,
  apiFailure,
  applicationSaved,
  fetchMock,
  requestedPaths,
  sentBodies,
  stubFetch,
} from "./application-test-helpers";

const SECOND_JOB_ID = "10000000-0000-4000-8000-000000000003";
const THIRD_JOB_ID = "10000000-0000-4000-8000-000000000004";
const SECOND_TITLE = "Platform Engineer";
const NO_COUNTS: TrackedApplicationCounts = {
  all: 0,
  saved: 0,
  applied: 0,
  interviewing: 0,
  withdrew: 0,
  rejected: 0,
  hired: 0,
  dismissed: 0,
};

function item(
  jobId: string,
  title: string,
  overrides: Partial<SavedApplication> = {},
): SavedApplication {
  return {
    jobId,
    title,
    status: "saved",
    reviewState: "opened",
    jobClosed: false,
    company: { id: COMPANY_ID, name: EMPLOYER },
    location: null,
    salary: null,
    applyUrl: null,
    lastCheckedAt: "2026-12-21T09:00:00.000Z",
    updatedAt: "2026-12-22T09:00:00.000Z",
    ...overrides,
  };
}

function page(items: SavedApplication[], nextCursor: string | null) {
  return Response.json({
    data: { applications: items, nextCursor },
    meta: { requestId: "request-5" },
  });
}

function renderTracker(
  items: SavedApplication[],
  options: {
    filter?: TrackerFilter;
    nextCursor?: string | null;
    counts?: TrackedApplicationCounts;
  } = {},
) {
  return render(
    <ApplicationTracker
      initial={{
        applications: items,
        nextCursor: options.nextCursor ?? null,
        counts: options.counts ?? NO_COUNTS,
      }}
      filter={options.filter}
    />,
  );
}

function statusSelect(title: string) {
  return screen.getByRole("combobox", {
    name: `Application status for ${title} at ${EMPLOYER}`,
  });
}

function chips() {
  return screen.getByRole("navigation", { name: "Filter by status" });
}

function chipHrefs() {
  return within(chips())
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));
}

function filterCount(label: string) {
  return within(chips()).getByRole("link", { name: new RegExp(`^${label}`) })
    .textContent;
}

function menuButton(title: string) {
  return screen.getByRole("button", {
    name: `More actions for ${title} at ${EMPLOYER}`,
  });
}

beforeEach(stubFetch);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("application tracker", () => {
  it("lists each tracked job as a row in one list with its update date, status and actions", () => {
    renderTracker([
      item(JOB_ID, TITLE),
      item(SECOND_JOB_ID, SECOND_TITLE, { status: "applied" }),
    ]);

    const list = screen.getByRole("list", { name: "Tracked jobs" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(
      within(list).getByRole("link", { name: TITLE }).getAttribute("href"),
    ).toBe(`/jobs/${JOB_ID}`);
    expect(within(list).getAllByText("22 Dec 2026")).toHaveLength(2);
    expect((statusSelect(TITLE) as HTMLSelectElement).value).toBe("saved");
    expect((statusSelect(SECOND_TITLE) as HTMLSelectElement).value).toBe(
      "applied",
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("offers View job, Open on the employer and Unsave, and no note", () => {
    renderTracker([
      item(JOB_ID, TITLE, { applyUrl: "https://jobs.example.com/1" }),
    ]);

    fireEvent.click(menuButton(TITLE));

    const labels = screen
      .getAllByRole("menuitem")
      .map((entry) => entry.textContent ?? "");
    expect(labels[0]).toBe("View job");
    expect(labels[1]).toContain(`Open on ${EMPLOYER}`);
    expect(labels[2]).toBe("Unsave");
    expect(labels.join(" ")).not.toMatch(/note/i);
  });

  it("names the action Remove from Applications for a job with another status and hides the employer link once closed", () => {
    renderTracker([
      item(JOB_ID, TITLE, {
        status: "applied",
        jobClosed: true,
        applyUrl: "https://jobs.example.com/1",
      }),
    ]);

    expect(screen.getByText("Role closed")).toBeTruthy();
    fireEvent.click(menuButton(TITLE));
    const labels = screen
      .getAllByRole("menuitem")
      .map((entry) => entry.textContent ?? "");
    expect(labels).toEqual(["View job", "Remove from Applications"]);
  });

  it("unsaves with an Undo toast, updates the counts and restores on Undo", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderTracker([item(JOB_ID, TITLE)], {
      counts: { ...NO_COUNTS, all: 1, saved: 1 },
    });

    fireEvent.click(menuButton(TITLE));
    fireEvent.click(screen.getByRole("menuitem", { name: "Unsave" }));

    expect(screen.queryByRole("link", { name: TITLE })).toBeNull();
    expect(filterCount("Saved")).toBe("Saved 0");
    expect(await screen.findByText(`${TITLE} unsaved.`)).toBeTruthy();
    expect(sentBodies()).toEqual([{ status: null }]);

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    expect(await screen.findByRole("link", { name: TITLE })).toBeTruthy();
    expect(sentBodies()).toEqual([{ status: null }, { status: "saved" }]);
    expect(filterCount("Saved")).toBe("Saved 1");
  });

  it("puts the row back and says so when the removal fails", async () => {
    fetchMock.mockResolvedValue(apiFailure());
    renderTracker([item(JOB_ID, TITLE)]);

    fireEvent.click(menuButton(TITLE));
    fireEvent.click(screen.getByRole("menuitem", { name: "Unsave" }));

    expect(await screen.findByText(/couldn.t update/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: TITLE })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("moves a job out of Not for me from that filter", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderTracker(
      [item(JOB_ID, TITLE, { status: null, reviewState: "dismissed" })],
      { filter: "dismissed", counts: { ...NO_COUNTS, dismissed: 1 } },
    );

    expect(screen.getByText("Not for me", { selector: "span" })).toBeTruthy();
    fireEvent.click(menuButton(TITLE));
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Show in my jobs again" }),
    );

    await waitFor(() =>
      expect(sentBodies()).toEqual([{ reviewState: "opened" }]),
    );
  });

  it("shows a plain count on each chip and updates it when a status changes", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderTracker([item(JOB_ID, TITLE)], {
      counts: { ...NO_COUNTS, all: 1, saved: 1 },
    });

    expect(filterCount("All")).toBe("All 1");
    expect(filterCount("Applied")).toBe("Applied 0");

    fireEvent.change(statusSelect(TITLE), { target: { value: "applied" } });

    await waitFor(() => expect(filterCount("Applied")).toBe("Applied 1"));
    expect(filterCount("Saved")).toBe("Saved 0");
    expect(filterCount("All")).toBe("All 1");
  });

  it("shows the Not for me chip only when there are dismissed jobs", () => {
    renderTracker([item(JOB_ID, TITLE)]);
    expect(chipHrefs()).not.toContain("/applications?status=dismissed");
    cleanup();

    renderTracker([item(JOB_ID, TITLE)], {
      counts: { ...NO_COUNTS, dismissed: 2 },
    });
    expect(chipHrefs()).toEqual([
      "/applications",
      "/applications?status=saved",
      "/applications?status=applied",
      "/applications?status=interviewing",
      "/applications?status=withdrew",
      "/applications?status=rejected",
      "/applications?status=hired",
      "/applications?status=dismissed",
    ]);
  });

  it("marks the current chip", () => {
    renderTracker([item(JOB_ID, TITLE, { status: "applied" })], {
      filter: "applied",
    });

    const current = within(chips())
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Applied 0"]);
  });

  it("explains an empty tracker and points to search", () => {
    renderTracker([]);

    expect(
      screen.getByRole("heading", { name: "Nothing tracked yet" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Search jobs" }).getAttribute("href"),
    ).toBe("/search");
  });

  it("explains an empty filter and offers to show everything", () => {
    renderTracker([], { filter: "withdrew" });

    expect(
      screen.getByRole("heading", { name: "No jobs marked Withdrew." }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Show all tracked jobs" })
        .getAttribute("href"),
    ).toBe("/applications");
  });

  it("loads the next page of the same filter without repeating a job", async () => {
    fetchMock.mockResolvedValue(
      page(
        [
          item(JOB_ID, TITLE, { status: "applied" }),
          item(THIRD_JOB_ID, "Data Engineer", { status: "applied" }),
        ],
        null,
      ),
    );
    renderTracker([item(JOB_ID, TITLE, { status: "applied" })], {
      filter: "applied",
      nextCursor: "cursor-1",
    });

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));

    expect(
      await screen.findByRole("link", { name: "Data Engineer" }),
    ).toBeTruthy();
    expect(screen.getAllByRole("link", { name: TITLE })).toHaveLength(1);
    const query = new URL(requestedPaths()[0], "https://buzzscout.example");
    expect(Object.fromEntries(query.searchParams)).toMatchObject({
      tracked: "true",
      status: "applied",
      cursor: "cursor-1",
    });
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });
});
