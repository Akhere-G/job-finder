import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { searchJobsAction } from "@/app/actions/search";
import JobResults, { ResultsLoading } from "@/app/jobs/job-results";
import { ResultsStatusProvider } from "@/components/search/ResultsStatus";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import {
  DEFAULT_RESULT_VIEW,
  type ResultView,
  resultsHref,
} from "@/lib/search/result-view";
import type { SearchJob, SearchResponse } from "@/lib/search/response";

vi.mock("@/app/actions/search", () => ({ searchJobsAction: vi.fn() }));
vi.mock("@/app/actions/application-states", () => ({
  loadApplicationStatesAction: vi.fn(),
}));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const criteria = searchCriteriaSchema.parse({
  roles: [{ title: "Backend Engineer" }],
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

    const { container } = render(
      await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }),
    );

    expect(searchJobsAction).toHaveBeenCalledWith(
      criteria,
      DEFAULT_RESULT_VIEW,
    );
    expect(screen.getByText("2 matches")).toBeTruthy();
    expect(screen.getByText(/Jobs checked between/).textContent).toContain(
      "6 Dec 2026",
    );
    expect(
      Array.from(
        screen.getAllByRole("heading", { level: 3 }),
        (h) => h.textContent,
      ),
    ).toEqual(["Backend Engineer", "Platform Engineer"]);
    expect(
      within(screen.getByRole("list", { name: "Ranked jobs" })).getAllByText(
        "Best match",
      ),
    ).toHaveLength(1);
    const chips = screen.getAllByRole("list", { name: "Why it fits" })[0];
    expect(
      Array.from(chips.querySelectorAll("li"), (li) => li.textContent),
    ).toEqual(job.reasons);
    for (const copy of [
      "Acme Engineering",
      "London, UK",
      "Hybrid",
      "£52,000–£65,000 per year",
      job.fitSummary,
      "Location not stated",
      "Work mode not listed",
      "Salary not listed",
    ]) {
      expect(screen.getAllByText(copy).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByText(/Source: Ashby/).length).toBe(2);
    for (const timestamp of [firstSeenAt, lastCheckedAt, laterCheckAt]) {
      expect(
        container.querySelector(`time[datetime="${timestamp}"]`),
      ).toBeTruthy();
    }
    fireEvent.click(
      screen.getAllByRole("button", { name: /^More actions for / })[0],
    );
    const link = screen.getByRole("menuitem", {
      name: /Apply on .*opens in a new tab/,
    });
    expect(link.getAttribute("href")).toBe(job.applyUrl);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(container.textContent).not.toContain("%");
  });

  it("links each job to its detail with the search that found it", async () => {
    respond([job]);

    render(await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }));

    const link = screen.getByRole("link", { name: job.title });
    expect(link.getAttribute("href")).toBe(
      `/jobs/${job.jobId}?roles=Backend+Engineer&location=london&workMode=hybrid`,
    );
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

    render(await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }));

    const cards = screen
      .getAllByRole("listitem")
      .filter((item) => item.querySelector("h3"));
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

    render(await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }));

    expect(loadApplicationStatesAction).toHaveBeenCalledWith([job.jobId]);
    expect(
      screen.queryByRole("combobox", { name: /Application status/ }),
    ).toBeNull();
  });

  it("shows a signed-in user their saved state and application status for each result", async () => {
    respond([job]);
    vi.mocked(loadApplicationStatesAction).mockResolvedValue({
      [job.jobId]: { status: "applied", reviewState: "opened" },
    });

    render(await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }));

    expect(screen.getByText("Applied")).toBeTruthy();
    expect(
      screen.queryByRole("combobox", { name: /Application status/ }),
    ).toBeNull();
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

    render(await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }));

    const status = screen.getByText(
      /Some employers couldn't be checked just now/,
    );
    expect(status.textContent).toContain("Showing jobs last checked");
    expect(status.querySelector("time")?.dateTime).toBe(lastCheckedAt);
    expect(screen.getByRole("heading", { name: job.title })).toBeTruthy();
  });

  it("does not invent a time for boards that have never been checked", async () => {
    respond([], { partialCoverage: true, oldestCheckAt: null });

    const { container } = render(
      await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }),
    );

    expect(
      screen.getByText(/Some employers couldn't be checked just now/),
    ).toBeTruthy();
    expect(container.querySelector("time")).toBeNull();
  });

  it("shows the top matches out of the total and links to the next page", async () => {
    const view: ResultView = { sort: "newest", page: 1 };
    respond([job, { ...job, jobId: "10000000-0000-4000-8000-000000000003" }], {
      totalCount: 45,
      page: 1,
      sort: "newest",
      hasMore: true,
    });

    render(await JobResults({ criteria, view }));

    expect(searchJobsAction).toHaveBeenCalledWith(criteria, view);
    expect(screen.getByText("Top 2 of 45 matches")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Show more results" }),
    ).toHaveProperty(
      "href",
      expect.stringContaining(resultsHref(criteria, { ...view, page: 2 })),
    );
    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings.map((heading) => heading.id)).toEqual([
      "result-0",
      "result-1",
    ]);
    expect(headings[0].tabIndex).toBe(-1);
  });

  it("asks the searcher to refine once the last page still leaves matches out", async () => {
    respond([job], { totalCount: 130, page: 5, hasMore: false });

    render(await JobResults({ criteria, view: { sort: "best", page: 5 } }));

    expect(
      screen.getByText(
        "Showing the first 1 matches. Refine your search to see others.",
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: "Show more results" }),
    ).toBeNull();
  });

  it("puts the count, or the empty result, in the lasting status region", async () => {
    respond([job], { totalCount: 45, hasMore: true });
    const { unmount } = render(
      <ResultsStatusProvider>
        {await JobResults({ criteria, view: DEFAULT_RESULT_VIEW })}
      </ResultsStatusProvider>,
    );
    expect(document.querySelector("[data-results-status]")?.textContent).toBe(
      "Top 1 of 45 matches",
    );
    unmount();

    respond([], { employerCount: 0 });
    render(
      <ResultsStatusProvider>
        {await JobResults({ criteria, view: DEFAULT_RESULT_VIEW })}
      </ResultsStatusProvider>,
    );
    expect(document.querySelector("[data-results-status]")?.textContent).toBe(
      "No roles meet all your criteria yet.",
    );
  });

  it("offers a sort that keeps the criteria and starts again from the first page", async () => {
    respond([job], { page: 3 });

    render(await JobResults({ criteria, view: { sort: "salary", page: 3 } }));

    const sort = screen.getByRole("combobox", { name: "Sort by" });
    expect(sort).toHaveProperty("value", "salary");
    const form = sort.closest("form");
    expect(form?.getAttribute("action")).toBe("/jobs");
    expect(form?.getAttribute("method")).toBe("get");
    const fields = Object.fromEntries(
      new FormData(form ?? undefined).entries(),
    );
    expect(fields).toMatchObject({
      roles: "Backend Engineer",
      location: "london",
      workMode: "hybrid",
      sort: "salary",
    });
    expect(fields).not.toHaveProperty("page");
  });

  it("announces a completed search with no results and names the coverage", async () => {
    respond([], { employerCount: 36 });

    render(await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }));

    expect(
      screen.getByRole("heading", {
        name: "No roles meet all your criteria yet.",
      }),
    ).toBeTruthy();
    const empty = screen.getByText(/BuzzScout searches/);
    expect(empty.textContent).toBe("BuzzScout searches 36 UK tech employers.");
    expect(
      within(empty).getByRole("link", { name: "36 UK tech employers" }),
    ).toHaveProperty("pathname", "/employers");
  });

  it("does not name the coverage when no employers are covered", async () => {
    respond([], { employerCount: 0 });

    render(await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }));

    expect(
      screen.getByRole("heading", {
        name: "No roles meet all your criteria yet.",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Edit search" }).getAttribute("href"),
    ).toBe("/search?roles=Backend+Engineer&location=london&workMode=hybrid");
    expect(screen.queryByRole("link", { name: /UK tech employer/ })).toBeNull();
  });

  it("shows the catalogue coverage beside the result count", async () => {
    respond([job], { employerCount: 36, oldestCheckAt: lastCheckedAt });

    render(await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }));

    const summary = screen.getByText("1 match").parentElement;
    expect(summary?.textContent).toContain(
      "Searching 36 UK tech employers, checked 6 Dec 2026, 11:00 GMT.",
    );
  });

  it("offers a retry for an error without exposing backend details", async () => {
    vi.mocked(searchJobsAction).mockResolvedValue({
      ok: false,
      requestId: "search-request",
      error: { code: "DATABASE_UNAVAILABLE", message: "private diagnostic" },
    });

    render(await JobResults({ criteria, view: DEFAULT_RESULT_VIEW }));

    expect(screen.getByRole("alert").textContent).toContain(
      "We couldn't load results just now. Your search is still here.",
    );
    expect(screen.queryByText(/private diagnostic/)).toBeNull();
    expect(
      screen.getByRole("link", { name: "Try again" }).getAttribute("href"),
    ).toBe("/jobs?roles=Backend+Engineer&location=london&workMode=hybrid");
  });
});
