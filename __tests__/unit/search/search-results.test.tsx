import type { StoredProfileDetails } from "@/lib/accounts/read-profile-details";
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
import SearchResults, { ResultsLoading } from "@/app/search/search-results";
import { ResultsStatusProvider } from "@/components/search/ResultsStatus";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { DEFAULT_RESULT_VIEW, resultsHref } from "@/lib/search/result-view";
import type { SearchJob, SearchResponse } from "@/lib/search/response";

const push = vi.fn();
vi.mock("@/app/actions/search", () => ({ searchJobsAction: vi.fn() }));
vi.mock("@/app/actions/application-states", () => ({
  loadApplicationStatesAction: vi.fn(),
}));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const criteria = searchCriteriaSchema.parse({
  roles: [{ title: "Backend Engineer" }],
  location: "london",
  workMode: "hybrid",
});
const lastCheckedAt = "2026-12-06T11:00:00.000Z";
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
  reasons: ["Title matches Backend Engineer"],
  missingInformation: [],
  source: "ashby",
  applyUrl: "https://jobs.ashbyhq.com/acme/backend",
  firstSeenAt: "2026-12-03T12:00:00.000Z",
  lastCheckedAt,
  postedAt: null,
  collapsedCount: 0,
  match: null,
  distanceMiles: null,
};
const matched: SearchJob = {
  ...job,
  jobId: "10000000-0000-4000-8000-000000000003",
  title: "Senior Backend Engineer",
  match: {
    verdict: "worth_a_look",
    badges: [
      { label: "Far away (≈ 80 miles)", tone: "red" },
      { label: "Pay meets your minimum", tone: "sage" },
    ],
    reasons: ["Title matches Backend Engineer"],
    watchOut: ["About 80 miles from home"],
  },
};

function respond(results: SearchJob[], meta?: Partial<SearchResponse["meta"]>) {
  vi.mocked(searchJobsAction).mockResolvedValue({
    ok: true,
    data: { results },
    meta: {
      resultCount: results.length,
      totalCount: results.length,
      page: 1,
      pageCount: 1,
      sort: "best",
      hiddenCount: 0,
      tooFarCount: 0,
      avoidedSectorCount: 0,
      personalised: false,
      boardsChecked: 2,
      employerCount: 36,
      oldestCheckAt: lastCheckedAt,
      partialCoverage: false,
      requestId: "search-request",
      ...meta,
    },
  });
}

async function renderResults(
  view = DEFAULT_RESULT_VIEW,
  profile: StoredProfileDetails | null = null,
) {
  return render(
    <ResultsStatusProvider>
      {await SearchResults({ criteria, view, profile })}
    </ResultsStatusProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadApplicationStatesAction).mockResolvedValue(null);
});
afterEach(cleanup);

describe("search results", () => {
  it("announces loading with skeleton rows", () => {
    render(<ResultsLoading />);

    expect(screen.getByRole("status").textContent).toContain("Loading results");
  });

  it("lists every row in one card with facts, the fit line and the job menu", async () => {
    respond([job]);

    await renderResults();

    const list = screen.getByRole("list", { name: "Ranked jobs" });
    expect(list.closest("[data-slot=page-card]")).toBeTruthy();
    const row = within(list).getByRole("article");
    for (const copy of [
      "Acme Engineering",
      "London, UK",
      "Hybrid",
      "£52,000–£65,000 per year",
      job.fitSummary,
    ]) {
      expect(within(row).getByText(copy)).toBeTruthy();
    }
    expect(
      within(row).getByRole("link", { name: job.title }).getAttribute("href"),
    ).toBe(
      `/jobs/${job.jobId}?roles=Backend+Engineer&location=london&workMode=hybrid`,
    );
    fireEvent.click(
      within(row).getByRole("button", { name: /^More actions for / }),
    );
    expect(
      screen
        .getByRole("menuitem", { name: /Apply on .*opens in a new tab/ })
        .getAttribute("href"),
    ).toBe(job.applyUrl);
  });

  it("shows the verdict, the warning badges and the reasons of a profile match", async () => {
    respond([matched], { personalised: true });

    await renderResults();

    const row = screen.getByRole("article");
    expect(within(row).getByText("Worth a look")).toBeTruthy();
    expect(
      within(row).getByText("Far away (≈ 80 miles)").getAttribute("data-tone"),
    ).toBe("red");
    expect(row.textContent).toContain(
      "Why it suits you: Title matches Backend Engineer",
    );
    expect(row.textContent).toContain("Watch out: About 80 miles from home");
  });

  it("puts the count and coverage in the status line and the live region", async () => {
    respond([job], { totalCount: 45, page: 2, pageCount: 3 });

    await renderResults({ ...DEFAULT_RESULT_VIEW, page: 2 });

    expect(
      document.querySelector("[data-slot=results-status-line]")?.textContent,
    ).toContain("45 jobs · Searching 36 UK tech employers, checked");
    expect(document.querySelector("[data-results-status]")?.textContent).toBe(
      "45 jobs, page 2 of 3",
    );
  });

  it("marks the chosen sort as pressed and starts a new sort on page 1", async () => {
    respond([job], { page: 2, pageCount: 3, sort: "salary" });

    await renderResults({ ...DEFAULT_RESULT_VIEW, sort: "salary", page: 2 });

    const sorts = screen.getByRole("group", { name: "Sort results" });
    expect(
      within(sorts)
        .getByRole("button", { name: "Highest pay" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(within(sorts).getByRole("button", { name: "Closest" }));
    expect(push).toHaveBeenCalledWith(
      resultsHref(criteria, {
        ...DEFAULT_RESULT_VIEW,
        sort: "closest",
        page: 1,
      }),
      { scroll: false },
    );
  });

  it("pages in its own card below the results with previous and next links", async () => {
    respond([job], { totalCount: 45, page: 2, pageCount: 3 });

    await renderResults({ ...DEFAULT_RESULT_VIEW, page: 2 });

    const pages = screen.getByRole("navigation", { name: "Result pages" });
    const pagesCard = pages.closest("[data-slot=page-card]");
    expect(pagesCard).not.toBeNull();
    expect(pagesCard?.querySelector("ol, ul") ?? null).toBeNull();
    expect(within(pages).getByText("Page 2 of 3")).toBeTruthy();
    expect(
      within(pages)
        .getByRole("link", { name: "Previous page" })
        .getAttribute("href"),
    ).toBe(resultsHref(criteria, { ...DEFAULT_RESULT_VIEW, page: 1 }));
    expect(
      within(pages)
        .getByRole("link", { name: "Next page" })
        .getAttribute("href"),
    ).toBe(resultsHref(criteria, { ...DEFAULT_RESULT_VIEW, page: 3 }));
  });

  it("offers the might-not-be-a-fit toggle only for a profile search", async () => {
    respond([job]);
    const { unmount } = await renderResults();
    expect(
      screen.queryByRole("button", {
        name: "Show roles that might not be a fit",
      }),
    ).toBeNull();
    unmount();

    respond([matched], { personalised: true, hiddenCount: 4 });
    await renderResults();
    const toggle = screen.getByRole("button", {
      name: "Show roles that might not be a fit",
    });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(push).toHaveBeenCalledWith(
      resultsHref(criteria, { ...DEFAULT_RESULT_VIEW, showAll: true }),
      { scroll: false },
    );
  });

  it("says how many jobs in avoided sectors are hidden, with a link to the Profile", async () => {
    respond([matched], { personalised: true, avoidedSectorCount: 1 });

    await renderResults(DEFAULT_RESULT_VIEW, null);

    const note = screen.getByText(/1 job in sectors you avoid is hidden/);
    expect(
      within(note)
        .getByRole("link", { name: "Edit profile" })
        .getAttribute("href"),
    ).toBe("/profile");
  });

  it("says how many jobs beyond the max distance are hidden, with a link to the Profile", async () => {
    respond([matched], { personalised: true, tooFarCount: 2 });
    const profile: StoredProfileDetails = {
      profile: {
        summary: null,
        version: 1,
        onboardedAt: null,
        targetRoles: ["Backend Engineer"],
        minimumPay: null,
        payCurrency: null,
        payPeriod: null,
        homeTownKey: "reading",
        maxDistanceMiles: 50,
        willingToRelocate: false,
        workModes: [],
        extraSkills: [],
        desiredSectors: [],
        unwantedSectors: [],
        companyValues: [],
        companySizes: [],
        needsVisaSponsorship: false,
        employmentTypes: [],
      },
      experiences: [],
      projects: [],
    };

    await renderResults(DEFAULT_RESULT_VIEW, profile);

    const note = screen.getByText(/2 jobs further than 50 miles are hidden/);
    expect(
      within(note)
        .getByRole("link", { name: "Edit profile" })
        .getAttribute("href"),
    ).toBe("/profile");
  });

  it("shows an empty state that names the coverage", async () => {
    respond([]);

    await renderResults();

    expect(
      screen.getByRole("heading", {
        name: "No roles meet all your criteria yet.",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "36 UK tech employers" }),
    ).toHaveProperty("pathname", "/employers");
    expect(document.querySelector("[data-results-status]")?.textContent).toBe(
      "No roles meet all your criteria yet.",
    );
  });

  it("offers a retry for an error without exposing backend details", async () => {
    vi.mocked(searchJobsAction).mockResolvedValue({
      ok: false,
      requestId: "search-request",
      error: { code: "DATABASE_UNAVAILABLE", message: "private diagnostic" },
    });

    await renderResults();

    expect(screen.getByRole("alert").textContent).toContain(
      "We couldn't load results",
    );
    expect(screen.queryByText(/private diagnostic/)).toBeNull();
    expect(
      screen.getByRole("link", { name: "Try again" }).getAttribute("href"),
    ).toBe(resultsHref(criteria, DEFAULT_RESULT_VIEW));
  });
});
