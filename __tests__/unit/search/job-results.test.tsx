import { cleanup, render, screen } from "@testing-library/react";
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
};

function respond(results: SearchJob[], meta?: Partial<SearchResponse["meta"]>) {
  vi.mocked(searchJobsAction).mockResolvedValue({
    ok: true,
    data: { results },
    meta: {
      resultCount: results.length,
      boardsChecked: 2,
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
    expect(screen.getByText("2 matches")).toBeTruthy();
    expect(
      Array.from(
        screen.getAllByRole("heading", { level: 3 }),
        (h) => h.textContent,
      ),
    ).toEqual(["Backend Engineer", "Platform Engineer"]);
    expect(screen.getAllByText("Best match")).toHaveLength(1);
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
    const link = screen.getAllByRole("link", {
      name: /Apply on the employer's site/,
    })[0];
    expect(link.getAttribute("href")).toBe(job.applyUrl);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(container.textContent).not.toContain("%");
  });

  it("links each job to its detail with the search that found it", async () => {
    respond([job]);

    render(await JobResults({ criteria }));

    const link = screen.getByRole("link", { name: /View job/ });
    expect(link.getAttribute("href")).toBe(
      `/jobs/${job.jobId}?roles=Backend+Engineer&location=london&workMode=hybrid`,
    );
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

    expect(screen.getByText("Applied")).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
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

  it("suggests how to widen a search with no results", async () => {
    respond([]);

    render(await JobResults({ criteria }));

    expect(
      screen.getByRole("heading", {
        name: "No roles meet all your criteria yet.",
      }),
    ).toBeTruthy();
    expect(screen.getByText("Try widening one thing at a time:")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Edit search" }).getAttribute("href"),
    ).toBe("/search?roles=Backend+Engineer&location=london&workMode=hybrid");
  });

  it("offers a retry for an error without exposing backend details", async () => {
    vi.mocked(searchJobsAction).mockResolvedValue({
      ok: false,
      requestId: "search-request",
      error: { code: "DATABASE_UNAVAILABLE", message: "private diagnostic" },
    });

    render(await JobResults({ criteria }));

    expect(screen.getByRole("alert").textContent).toContain(
      "We couldn't load results just now. Your search is still here.",
    );
    expect(screen.queryByText(/private diagnostic/)).toBeNull();
    expect(
      screen.getByRole("link", { name: "Try again" }).getAttribute("href"),
    ).toBe("/jobs?roles=Backend+Engineer&location=london&workMode=hybrid");
    expect(
      screen.getByRole("link", { name: "Edit search" }).getAttribute("href"),
    ).toBe("/search?roles=Backend+Engineer&location=london&workMode=hybrid");
  });
});
