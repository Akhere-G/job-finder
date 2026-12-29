import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadMatchDayAction } from "@/app/actions/daily-jobs";
import { DailyJobs } from "@/components/jobs/DailyJobs";
import type { DailyJob } from "@/lib/jobs/daily-jobs";
import {
  applicationSaved,
  fetchMock,
  sentBodies,
  stubFetch,
} from "../applications/application-test-helpers";

vi.mock("@/app/actions/daily-jobs", () => ({ loadMatchDayAction: vi.fn() }));

const TODAY = "2026-12-25";
const YESTERDAY = "2026-12-24";

function dailyJob(overrides: Partial<DailyJob> = {}): DailyJob {
  return {
    jobId: "10000000-0000-4000-8000-000000000001",
    title: "Frontend Engineer",
    employerName: "Octopus Energy",
    location: "Reading, UK",
    workMode: "hybrid",
    salary: { min: 55000, max: 70000, currency: "GBP", period: "year" },
    applyUrl: "https://jobs.ashbyhq.com/octopus/1",
    verdict: "strong_match",
    badges: [
      { label: "Strong match", tone: "sage" },
      { label: "Pays your minimum", tone: "sage" },
    ],
    reason: "Your React years match what they ask for.",
    watchOut: "They want Storybook.",
    application: null,
    ...overrides,
  };
}

const second = dailyJob({
  jobId: "10000000-0000-4000-8000-000000000002",
  title: "UI Engineer",
  watchOut: null,
});

function renderJobs() {
  return render(
    <DailyJobs
      today={TODAY}
      days={[
        { matchedOn: TODAY, count: 2 },
        { matchedOn: YESTERDAY, count: 1 },
      ]}
      todaysJobs={[dailyJob(), second]}
      profileSummary="Frontend Engineer · £50,000+ a year"
    />,
  );
}

function todayGroup() {
  const summary = screen.getByText("Today").closest("details");
  if (!summary) throw new Error("Today is not an accordion");
  return summary;
}

describe("DailyJobs", () => {
  beforeEach(() => {
    stubFetch();
    vi.mocked(loadMatchDayAction).mockReset();
  });
  afterEach(cleanup);

  it("opens today with its count, fit and a footer to edit the Profile", () => {
    renderJobs();

    const today = todayGroup();
    expect(today.open).toBe(true);
    expect(within(today).getByText("2 new")).toBeTruthy();
    expect(within(today).getByText("Fri 25 Dec")).toBeTruthy();
    const row = within(today).getAllByRole("article")[0];
    expect(within(row).getByText("Strong match")).toBeTruthy();
    expect(within(row).getByText("Pays your minimum")).toBeTruthy();
    expect(within(row).getByText(/Your React years/)).toBeTruthy();
    expect(within(row).getByText(/They want Storybook/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Edit profile" })).toHaveProperty(
      "pathname",
      "/profile",
    );
    expect(loadMatchDayAction).not.toHaveBeenCalled();
  });

  it("shows an empty Today with a way to search directly when nothing matched", () => {
    render(
      <DailyJobs
        today={TODAY}
        days={[{ matchedOn: YESTERDAY, count: 1 }]}
        todaysJobs={[]}
        profileSummary="Frontend Engineer"
      />,
    );

    const today = todayGroup();
    expect(today.open).toBe(true);
    expect(
      within(today).getByRole("heading", {
        level: 3,
        name: "No matches today",
      }),
    ).toBeTruthy();
    expect(
      within(today).getByRole("link", { name: "Search jobs" }),
    ).toHaveProperty("pathname", "/search");
  });

  it("hides a job marked Not for me and brings it back with Undo", async () => {
    fetchMock.mockResolvedValue(applicationSaved());
    renderJobs();

    fireEvent.click(
      screen.getByRole("button", {
        name: "More actions for Frontend Engineer at Octopus Energy",
      }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Not for me" }));

    await screen.findByText(/Frontend Engineer hidden/);
    expect(
      screen.queryByRole("link", { name: "Frontend Engineer" }),
    ).toBeNull();
    expect(within(todayGroup()).getByText("1 new")).toBeTruthy();
    expect(sentBodies()).toEqual([{ reviewState: "dismissed" }]);

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    await screen.findByRole("link", { name: "Frontend Engineer" });
    expect(sentBodies()).toEqual([
      { reviewState: "dismissed" },
      { reviewState: "opened" },
    ]);
  });

  it("keeps the job when hiding it fails", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ error: { code: "X" } }, { status: 503 }),
    );
    renderJobs();

    fireEvent.click(
      screen.getByRole("button", {
        name: "More actions for Frontend Engineer at Octopus Energy",
      }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Not for me" }));

    await screen.findByText("Couldn’t hide Frontend Engineer. Try again.");
    expect(
      screen.getByRole("link", { name: "Frontend Engineer" }),
    ).toBeTruthy();
  });

  it("loads an earlier day only when it is opened", async () => {
    vi.mocked(loadMatchDayAction).mockResolvedValue([
      dailyJob({
        jobId: "10000000-0000-4000-8000-000000000003",
        title: "Platform Engineer",
      }),
    ]);
    renderJobs();

    const yesterday = screen.getByText("Yesterday").closest("details");
    if (!yesterday) throw new Error("Yesterday is not an accordion");
    expect(yesterday.open).toBe(false);
    expect(within(yesterday).getByText("1 job")).toBeTruthy();

    yesterday.open = true;
    fireEvent(yesterday, new Event("toggle"));

    await within(yesterday).findByRole("link", { name: "Platform Engineer" });
    expect(loadMatchDayAction).toHaveBeenCalledWith(YESTERDAY);
  });
});
