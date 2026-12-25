import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SignalsView, {
  type SignalsSearch,
} from "@/components/signals/SignalsView";

const { markMatchSeenAction } = vi.hoisted(() => ({
  markMatchSeenAction: vi.fn(async () => true),
}));
vi.mock("@/app/actions/signals", () => ({ markMatchSeenAction }));

const RUN_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";
const JOB_ID = "9c3f2e80-5b2c-4f50-9c77-0f5d2f3e9c03";
const COMPLETED_AT = "2026-12-21T05:30:00.000Z";

function search(overrides: Partial<SignalsSearch> = {}): SignalsSearch {
  return {
    savedSearchId: "7b2e1d7f-4a1b-4e4f-8b66-9e4c1e2d8b02",
    name: "Backend roles",
    completedAt: COMPLETED_AT,
    newestRunStatus: "complete",
    matches: [
      {
        searchRunId: RUN_ID,
        jobId: JOB_ID,
        title: "Platform Engineer",
        employerName: "Acme",
        location: "London, UK",
        workMode: "hybrid",
        salary: null,
        applyUrl: "https://job-boards.greenhouse.io/acme/jobs/1",
        fitSummary: "Title matches backend engineer",
        isNew: true,
      },
    ],
    ...overrides,
  };
}

beforeEach(() => markMatchSeenAction.mockClear());
afterEach(cleanup);

describe("signals view", () => {
  it("labels an unopened match New and drops the label once it is opened", () => {
    render(<SignalsView searches={[search()]} />);

    expect(screen.getByText("1 new")).toBeTruthy();
    expect(screen.getByText("New")).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", { name: /^More actions for / })[0],
    );
    expect(
      screen
        .getByRole("menuitem", { name: /Apply on .*opens in a new tab/ })
        .getAttribute("href"),
    ).toBe("https://job-boards.greenhouse.io/acme/jobs/1");
    const link = screen.getByRole("menuitem", { name: "View job" });
    expect(link.getAttribute("href")).toBe(`/jobs/${JOB_ID}`);

    fireEvent.click(link);

    expect(markMatchSeenAction).toHaveBeenCalledWith({
      searchRunId: RUN_ID,
      jobId: JOB_ID,
    });
    expect(screen.queryByText("New")).toBeNull();
    expect(screen.getByText("0 new")).toBeTruthy();
  });

  it("says all caught up only when there were matches and every one was opened", () => {
    const seen = search({
      matches: [{ ...search().matches[0], isNew: false }],
    });
    render(<SignalsView searches={[seen]} />);

    expect(
      screen.getByRole("heading", { name: "You're all caught up." }),
    ).toBeTruthy();
  });

  it("shows no new matches yet, never caught up, when no search has matches", () => {
    render(<SignalsView searches={[search({ matches: [] })]} />);

    expect(
      screen.getByRole("heading", { name: "No new matches yet." }),
    ).toBeTruthy();
    expect(screen.queryByText(/all caught up/)).toBeNull();
  });

  it("points to saved searches when there are no active searches", () => {
    render(<SignalsView searches={[]} />);

    expect(screen.getByText("You have no active searches.")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Create a search" })
        .getAttribute("href"),
    ).toBe("/searches/new");
  });

  it("says when the latest run failed while keeping the earlier results", () => {
    render(<SignalsView searches={[search({ newestRunStatus: "failed" })]} />);

    expect(
      screen.getByText(
        "The latest run failed. These are the results from the last run that finished.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Platform Engineer")).toBeTruthy();
  });

  it("says today's run didn't finish when nothing is new and the newest run failed", () => {
    render(
      <SignalsView
        searches={[search({ newestRunStatus: "failed", matches: [] })]}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Today's run didn't finish." }),
    ).toBeTruthy();
  });

  it("says when a search has not finished its first run", () => {
    render(
      <SignalsView
        searches={[
          search({
            completedAt: null,
            newestRunStatus: "pending",
            matches: [],
          }),
        ]}
      />,
    );

    expect(
      screen.getByText("The first run has not finished yet."),
    ).toBeTruthy();
  });
});
