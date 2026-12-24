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
import type { ApplicationStatus } from "@/lib/domain/application-transitions";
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
  not_applied: 0,
  applied: 0,
  user_withdrew: 0,
  company_rejected: 0,
};

function item(
  jobId: string,
  title: string,
  overrides: Partial<SavedApplication> = {},
): SavedApplication {
  return {
    jobId,
    title,
    status: "not_applied",
    reviewState: "saved",
    jobClosed: false,
    company: { id: COMPANY_ID, name: EMPLOYER },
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
    status?: ApplicationStatus;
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
      status={options.status}
    />,
  );
}

function statusSelect(title: string) {
  return screen.getByRole("combobox", {
    name: `Application status for ${title} at ${EMPLOYER}`,
  });
}

beforeEach(stubFetch);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("application tracker", () => {
  it("lists each tracked job in a table with its employer, a link to the job and its status", () => {
    renderTracker([
      item(JOB_ID, TITLE),
      item(SECOND_JOB_ID, SECOND_TITLE, { status: "applied" }),
    ]);

    const table = screen.getByRole("table", { name: "Tracked jobs" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Job", "Status"]);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(
      within(table).getByRole("link", { name: TITLE }).getAttribute("href"),
    ).toBe(`/jobs/${JOB_ID}`);
    expect(within(table).getAllByText(EMPLOYER)).toHaveLength(2);
    expect((statusSelect(TITLE) as HTMLSelectElement).value).toBe(
      "not_applied",
    );
    expect((statusSelect(SECOND_TITLE) as HTMLSelectElement).value).toBe(
      "applied",
    );
  });

  it("shows a plain count on each filter and updates it when a status changes", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderTracker([item(JOB_ID, TITLE)], {
      counts: { ...NO_COUNTS, all: 1, not_applied: 1 },
    });
    const filters = screen.getByRole("navigation", {
      name: "Filter by status",
    });
    const filterCount = (label: string) =>
      within(filters).getByRole("link", { name: new RegExp(`^${label}`) })
        .textContent;

    expect(filterCount("All")).toBe("All 1");
    expect(filterCount("Applied")).toBe("Applied 0");

    fireEvent.change(statusSelect(TITLE), { target: { value: "applied" } });

    await waitFor(() => expect(filterCount("Applied")).toBe("Applied 1"));
    expect(filterCount("All")).toBe("All 1");
  });

  it("groups closed roles after the open ones", () => {
    renderTracker([
      item(JOB_ID, TITLE, { jobClosed: true }),
      item(SECOND_JOB_ID, SECOND_TITLE),
    ]);

    const closed = screen.getByRole("region", { name: "Closed roles (1)" });
    expect(within(closed).getByRole("link", { name: TITLE })).toBeTruthy();
    expect(
      within(closed).queryByRole("link", { name: SECOND_TITLE }),
    ).toBeNull();
  });

  it("marks the jobs that are saved", () => {
    renderTracker([
      item(JOB_ID, TITLE, { reviewState: "saved" }),
      item(SECOND_JOB_ID, SECOND_TITLE, {
        reviewState: "opened",
        status: "applied",
      }),
    ]);

    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Saved")).toBeTruthy();
    expect(within(rows[1]).queryByText("Saved")).toBeNull();
  });

  it("shows no charts or percentages", () => {
    const { container } = renderTracker([
      item(JOB_ID, TITLE, { status: "applied" }),
    ]);

    expect(container.textContent).not.toMatch(/%/);
    expect(
      container.querySelector(
        'svg:not([aria-hidden="true"]), canvas, progress, meter',
      ),
    ).toBeNull();
  });

  it("labels a closed role and still lets its status change", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderTracker([
      item(JOB_ID, TITLE),
      item(SECOND_JOB_ID, SECOND_TITLE, { jobClosed: true }),
    ]);

    expect(screen.getAllByText("Role closed")).toHaveLength(1);
    const closedRow = screen.getByRole("row", { name: /Platform Engineer/ });
    expect(within(closedRow).getByText("Role closed")).toBeTruthy();

    const select = statusSelect(SECOND_TITLE);
    expect((select as HTMLSelectElement).disabled).toBe(false);
    fireEvent.change(select, { target: { value: "applied" } });

    expect(requestedPaths()).toEqual([`/api/applications/${SECOND_JOB_ID}`]);
    expect(sentBodies()).toEqual([{ status: "applied" }]);
    expect(await screen.findByText("Status updated to Applied.")).toBeTruthy();
  });

  it("does not label a role that is open", () => {
    renderTracker([item(JOB_ID, TITLE)]);

    expect(screen.queryByText("Role closed")).toBeNull();
  });

  it("offers a filter by status, marks the current one and links each to the page address", () => {
    renderTracker([item(JOB_ID, TITLE, { status: "applied" })], {
      status: "applied",
    });

    const filter = screen.getByRole("navigation", { name: "Filter by status" });
    const links = within(filter).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "All",
      "Not applied",
      "Applied",
      "Withdrawn",
      "Rejected by employer",
    ]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/applications",
      "/applications?status=not_applied",
      "/applications?status=applied",
      "/applications?status=user_withdrew",
      "/applications?status=company_rejected",
    ]);
    expect(
      links
        .filter((link) => link.getAttribute("aria-current") === "page")
        .map((link) => link.textContent),
    ).toEqual(["Applied"]);
  });

  it("marks All as current when there is no filter", () => {
    renderTracker([item(JOB_ID, TITLE)]);

    const current = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["All"]);
  });

  it("explains an empty tracker and points to search", () => {
    renderTracker([]);

    expect(
      screen.getByRole("heading", { name: "No tracked jobs yet." }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Save a role or set its status to keep track of it here.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Search jobs" }).getAttribute("href"),
    ).toBe("/search");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("explains an empty filter and offers to show everything", () => {
    renderTracker([], { status: "user_withdrew" });

    expect(
      screen.getByRole("heading", { name: "No jobs marked Withdrawn." }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Show all tracked jobs" })
        .getAttribute("href"),
    ).toBe("/applications");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("loads the next page of the same filter and adds it without repeating a job", async () => {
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
      status: "applied",
      nextCursor: "cursor-1",
    });

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));

    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Data Engineer" })).toBeTruthy(),
    );
    expect(screen.getAllByRole("link", { name: TITLE })).toHaveLength(1);
    const query = new URL(requestedPaths()[0], "https://buzzscout.example");
    expect(query.pathname).toBe("/api/applications");
    expect(Object.fromEntries(query.searchParams)).toMatchObject({
      tracked: "true",
      status: "applied",
      cursor: "cursor-1",
    });
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("keeps the list and announces the error when the next page cannot load", async () => {
    fetchMock.mockResolvedValue(apiFailure());
    renderTracker([item(JOB_ID, TITLE)], { nextCursor: "cursor-1" });

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));

    expect(
      await screen.findByText("Couldn’t load more tracked jobs. Try again."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: TITLE })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show more" })).toBeTruthy();
  });
});
