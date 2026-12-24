import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { loadJobDetailForSearchAction } from "@/app/actions/job-detail";
import JobDetailView from "@/app/jobs/[jobId]/job-detail-view";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import type { JobDetailForSearch } from "@/lib/search/job-detail-for-search";
import type { SearchJob } from "@/lib/search/response";

vi.mock("@/app/actions/job-detail", () => ({
  loadJobDetailForSearchAction: vi.fn(),
}));
vi.mock("@/app/actions/application-states", () => ({
  loadApplicationStatesAction: vi.fn(),
}));

const JOB_ID = "10000000-0000-4000-8000-000000000001";
const criteria = searchCriteriaSchema.parse({
  roles: ["Backend Engineer"],
  location: "london",
  workMode: "hybrid",
});
const job: JobDetailForSearch["job"] = {
  title: "Backend Engineer",
  employerName: "Acme Engineering",
  location: "London, UK",
  workMode: "hybrid",
  salary: { min: 52000, max: 65000, currency: "GBP", period: "year" },
  description: "Build APIs.",
  source: "ashby",
  applyUrl: "https://jobs.ashbyhq.com/acme/backend",
  closed: false,
  postedAt: null,
  firstSeenAt: "2026-12-03T12:00:00.000Z",
  lastCheckedAt: "2026-12-06T11:00:00.000Z",
};
const other: SearchJob = {
  jobId: "10000000-0000-4000-8000-000000000009",
  title: "Platform Engineer",
  company: { id: "10000000-0000-4000-8000-000000000002", name: "Beta" },
  location: "Leeds",
  workMode: "remote",
  salary: null,
  fitSummary: "Matches your role",
  reasons: [],
  missingInformation: [],
  source: "lever",
  applyUrl: "https://jobs.lever.co/beta/1",
  firstSeenAt: job.firstSeenAt,
  lastCheckedAt: job.lastCheckedAt,
  postedAt: null,
};
const search: JobDetailForSearch["search"] = {
  fitSummary: "Matches your role and location",
  rows: [
    {
      criterion: "role",
      verdict: "matches",
      detail: "Title matches Backend Engineer",
    },
    {
      criterion: "work_mode",
      verdict: "doesnt_match",
      detail: "Listed as remote",
    },
    {
      criterion: "salary",
      verdict: "not_stated",
      detail: "Salary not listed",
    },
  ],
  moreFromResults: [other],
};

function loads(detail: JobDetailForSearch | null) {
  vi.mocked(loadJobDetailForSearchAction).mockResolvedValue(detail);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadApplicationStatesAction).mockResolvedValue(null);
});
afterEach(cleanup);

describe("job detail", () => {
  it("explains the fit criterion by criterion and links back to the same search", async () => {
    loads({ job, search });

    render(await JobDetailView({ jobId: JOB_ID, criteria }));

    expect(loadJobDetailForSearchAction).toHaveBeenCalledWith(JOB_ID, criteria);
    expect(
      screen.getByRole("heading", { level: 1, name: job.title }),
    ).toBeTruthy();
    expect(screen.getByText(search.fitSummary)).toBeTruthy();
    const table = screen.getByRole("table");
    expect(
      Array.from(within(table).getAllByRole("row").slice(1), (row) =>
        Array.from(row.querySelectorAll("th, td"), (cell) => cell.textContent),
      ),
    ).toEqual([
      ["Role", "Matches", "Title matches Backend Engineer"],
      ["Work mode", "Doesn't match", "Listed as remote"],
      ["Salary", "Not stated", "Salary not listed"],
    ]);
    expect(
      screen
        .getByRole("link", { name: /Back to Backend Engineer results/ })
        .getAttribute("href"),
    ).toBe("/jobs?roles=Backend+Engineer&location=london&workMode=hybrid");
    const more = screen.getByRole("region", { name: "More from your results" });
    expect(
      within(more)
        .getByRole("link", { name: other.title })
        .getAttribute("href"),
    ).toBe(
      `/jobs/${other.jobId}?roles=Backend+Engineer&location=london&workMode=hybrid`,
    );
    expect(
      screen
        .getByRole("link", { name: /Apply on the employer's site/ })
        .getAttribute("href"),
    ).toBe(job.applyUrl);
  });

  it("invites a search instead of a fit when opened from a shared link", async () => {
    loads({ job, search: null });

    render(await JobDetailView({ jobId: JOB_ID, criteria: null }));

    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen.getByRole("heading", { name: "See how this role fits you" }),
    ).toBeTruthy();
    expect(
      screen
        .getAllByRole("link", { name: "Start a search" })
        .every((link) => link.getAttribute("href") === "/search"),
    ).toBe(true);
    expect(
      screen.queryByRole("region", { name: "More from your results" }),
    ).toBeNull();
  });

  it("says a closed role was removed and offers no apply link", async () => {
    loads({ job: { ...job, closed: true, applyUrl: null }, search });

    render(await JobDetailView({ jobId: JOB_ID, criteria }));

    expect(
      screen.getByText("This role has been removed from the employer's site."),
    ).toBeTruthy();
    expect(screen.getByText("Role closed")).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: /Apply on the employer's site/ }),
    ).toBeNull();
  });
});
