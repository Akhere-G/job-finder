import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { searchJobsAction } from "@/app/actions/search";
import JobResults, { ResultsLoading } from "@/app/jobs/job-results";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import type { SearchJob, SearchResponse } from "@/lib/search/response";

vi.mock("@/app/actions/search", () => ({ searchJobsAction: vi.fn() }));
vi.mock("@/app/actions/application-states", () => ({
  loadApplicationStatesAction: vi.fn(),
}));
vi.mock("next/server", () => ({ connection: vi.fn() }));

const criteria = searchCriteriaSchema.parse({
  roles: ["Backend Engineer"],
  location: "london",
  workMode: "hybrid",
});
const firstSeenAt = "2026-12-03T12:00:00.000Z";
const lastCheckedAt = "2026-12-06T11:00:00.000Z";
const laterCheckAt = "2026-12-06T12:00:00.000Z";
const job: SearchJob = {
  jobId: "10000000-0000-4000-8000-000000000001",
  title: "Backend Engineer",
  company: {
    id: "10000000-0000-4000-8000-000000000002",
    name: "Acme Engineering",
  },
  location: "London, UK",
  workMode: "hybrid",
  salary: { min: 52000, max: 65000, currency: "GBP", period: "year" },
  fitSummary: "Matches your role, location and work mode",
  reasons: [
    "Title matches Backend Engineer",
    "Listed location includes London",
  ],
  missingInformation: ["Job seniority unknown"],
  source: "ashby",
  applyUrl: "https://jobs.ashbyhq.com/acme/backend",
  firstSeenAt,
  lastCheckedAt,
  postedAt: null,
  collapsedCount: 0,
};

function respond(results: SearchJob[], meta?: Partial<SearchResponse["meta"]>) {
  vi.mocked(searchJobsAction).mockResolvedValue({
    ok: true,
    data: { results },
    meta: {
      resultCount: results.length,
      totalCount: results.length,
      page: 1,
      sort: "best",
      hasMore: false,
      boardsChecked: 2,
      employerCount: 2,
      oldestCheckAt: lastCheckedAt,
      partialCoverage: false,
      requestId: "search-request",
      ...meta,
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadApplicationStatesAction).mockResolvedValue(null);
});
afterEach(cleanup);

describe("job results", () => {
  it("announces loading results", () => {
    render(<ResultsLoading />);

    expect(screen.getByRole("status").textContent).toBe("Loading results…");
    expect(searchJobsAction).not.toHaveBeenCalled();
  });

  it("preserves ranking and presents fit, facts, source and real check times", async () => {
    respond([
      job,
      {
        ...job,
        jobId: "10000000-0000-4000-8000-000000000003",
        title: "Platform Engineer",
        location: null,
        workMode: "unspecified",
        salary: null,
        lastCheckedAt: laterCheckAt,
      },
    ]);

    const { container } = render(await JobResults({ criteria }));

    expect(searchJobsAction).toHaveBeenCalledWith(criteria);
    expect(screen.getByText("2 results")).toBeTruthy();
    expect(screen.getByText(/Jobs checked between/).textContent).toContain(
      "6 Dec 2026",
    );
    expect(
      Array.from(
        screen.getAllByRole("heading", { level: 2 }),
        (h) => h.textContent,
      ),
    ).toEqual(["Backend Engineer", "Platform Engineer"]);
    for (const copy of [
      "Acme Engineering",
      "London, UK",
      "Hybrid",
      "£52,000–£65,000 per year",
      job.fitSummary,
      job.reasons[0],
      job.missingInformation[0],
      "Ashby",
      "Location not stated",
      "Work mode not listed",
      "Salary not listed",
    ]) {
      expect(screen.getAllByText(copy).length).toBeGreaterThan(0);
    }
    for (const timestamp of [firstSeenAt, lastCheckedAt, laterCheckAt]) {
      expect(
        container.querySelector(`time[datetime="${timestamp}"]`),
      ).toBeTruthy();
    }
    const link = screen.getAllByRole("link", {
      name: /Apply on the employer's site/,
    })[0];
    expect(link.getAttribute("href")).toBe(job.applyUrl);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(container.textContent).not.toContain("%");
  });

  it("says how many more times the employer listed the same posting", async () => {
    respond([
      { ...job, collapsedCount: 2 },
      {
        ...job,
        jobId: "10000000-0000-4000-8000-000000000003",
        collapsedCount: 1,
      },
      {
        ...job,
        jobId: "10000000-0000-4000-8000-000000000004",
      },
    ]);

    render(await JobResults({ criteria }));

    const cards = screen
      .getAllByRole("listitem")
      .filter((item) => item.querySelector("h2"));
    expect(cards[0].textContent).toContain(
      "Also listed 2 more times by this employer",
    );
    expect(cards[1].textContent).toContain(
      "Also listed 1 more time by this employer",
    );
    expect(cards[2].textContent).not.toContain("Also listed");
  });

  it("shows no application controls to a guest", async () => {
    respond([job]);

    render(await JobResults({ criteria }));

    expect(loadApplicationStatesAction).toHaveBeenCalledWith([job.jobId]);
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("shows a signed-in user their saved state and application status for each result", async () => {
    respond([job]);
    vi.mocked(loadApplicationStatesAction).mockResolvedValue({
      [job.jobId]: { status: "applied", reviewState: "saved" },
    });

    render(await JobResults({ criteria }));

    const status = screen.getByRole("combobox", {
      name: `Application status for ${job.title} at ${job.company.name}`,
    });
    expect(status instanceof HTMLSelectElement && status.value).toBe("applied");
    expect(
      screen
        .getByRole("button", {
          name: `Save ${job.title} at ${job.company.name}`,
        })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("announces partial coverage and shows the stored job's actual check time", async () => {
    respond([job], { partialCoverage: true, oldestCheckAt: null });

    render(await JobResults({ criteria }));

    const status = screen.getByText(
      /Some employers couldn't be checked just now/,
    );
    expect(status.textContent).toContain("Showing jobs last checked");
    expect(status.querySelector("time")?.dateTime).toBe(lastCheckedAt);
    expect(screen.getByRole("heading", { name: job.title })).toBeTruthy();
  });

  it("does not invent a time for boards that have never been checked", async () => {
    respond([], { partialCoverage: true, oldestCheckAt: null });

    const { container } = render(await JobResults({ criteria }));

    expect(
      screen.getByText(/Some employers couldn't be checked just now/),
    ).toBeTruthy();
    expect(container.querySelector("time")).toBeNull();
  });

  it("announces a completed search with no results and names the coverage", async () => {
    respond([], { employerCount: 36 });

    render(await JobResults({ criteria }));

    const empty = screen.getByText(/No roles meet all your criteria yet/);
    expect(empty.textContent).toBe(
      "No roles meet all your criteria yet. BuzzScout searches 36 UK tech employers. Try broadening a filter.",
    );
    expect(
      within(empty).getByRole("link", { name: "36 UK tech employers" }),
    ).toHaveProperty("pathname", "/employers");
  });

  it("does not name the coverage when no employers are covered", async () => {
    respond([], { employerCount: 0 });

    render(await JobResults({ criteria }));

    expect(
      screen.getByText(
        "No roles meet all your criteria yet. Try broadening a filter.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: /UK tech employer/ })).toBeNull();
  });

  it("shows the catalogue coverage beside the result count", async () => {
    respond([job], { employerCount: 36, oldestCheckAt: lastCheckedAt });

    render(await JobResults({ criteria }));

    const status = screen.getByText("1 result").closest("[role=status]");
    expect(status?.textContent).toContain(
      "Searching 36 UK tech employers, checked 6 Dec 2026, 11:00 GMT.",
    );
  });

  it("offers a retry for an error without exposing backend details", async () => {
    vi.mocked(searchJobsAction).mockResolvedValue({
      ok: false,
      requestId: "search-request",
      error: { code: "DATABASE_UNAVAILABLE", message: "private diagnostic" },
    });

    render(await JobResults({ criteria }));

    expect(
      screen.getByText("We couldn't load results. Try again."),
    ).toBeTruthy();
    expect(screen.queryByText(/private diagnostic/)).toBeNull();
    expect(
      screen.getByRole("link", { name: "Try again" }).getAttribute("href"),
    ).toBe("/jobs?roles=Backend+Engineer&location=london&workMode=hybrid");
  });
});
