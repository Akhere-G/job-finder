import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { loadJobDetailAction } from "@/app/actions/job-detail";
import { loadJobFitDetailsAction } from "@/app/actions/job-fit";
import JobDetailView from "@/app/jobs/[jobId]/job-detail-view";
import type { JobFit } from "@/lib/jobs/job-fit";
import {
  applicationSaved,
  fetchMock,
  sentBodies,
  stubFetch,
} from "../applications/application-test-helpers";

vi.mock("@/app/actions/job-detail", () => ({ loadJobDetailAction: vi.fn() }));
vi.mock("@/app/actions/job-fit", () => ({ loadJobFitDetailsAction: vi.fn() }));
vi.mock("@/app/actions/application-states", () => ({
  loadApplicationStatesAction: vi.fn(),
}));

const JOB_ID = "10000000-0000-4000-8000-000000000001";
type Job = NonNullable<Awaited<ReturnType<typeof loadJobDetailAction>>>;

const job: Job = {
  title: "Frontend Engineer",
  employerName: "Octopus Energy",
  location: "London, UK",
  workMode: "hybrid",
  salary: { min: 55000, max: 70000, currency: "GBP", period: "year" },
  description: "Build <b>pages</b>.\n\nWork with a small team.",
  source: "greenhouse",
  applyUrl: "https://job-boards.greenhouse.io/octopus/jobs/1",
  closed: false,
  postedAt: "2026-12-23T09:00:00.000Z",
  firstSeenAt: "2026-12-23T12:00:00.000Z",
  lastCheckedAt: "2026-12-25T05:00:00.000Z",
};

const fit: JobFit = {
  verdict: "strong_match",
  badges: [
    { label: "Your level", tone: "sage" },
    { label: "Missing: Storybook", tone: "grey" },
  ],
  rows: [
    { criterion: "level", verdict: "matches", detail: "Suits your 4 years" },
    {
      criterion: "required_skills",
      verdict: "partial",
      detail: "You have 2 of 3: React, TypeScript. Missing: Storybook.",
    },
  ],
  required: {
    have: ["React", "TypeScript"],
    fromProject: [],
    missing: ["Storybook"],
  },
  niceToHave: { have: [], fromProject: [], missing: [] },
};

const REQUIREMENTS = ["3+ years building React apps", "Writes tests"];

function loads({
  detail = job,
  jobFit = fit,
  signedIn = true,
}: { detail?: Job; jobFit?: JobFit | null; signedIn?: boolean } = {}) {
  vi.mocked(loadJobDetailAction).mockResolvedValue(detail);
  vi.mocked(loadJobFitDetailsAction).mockResolvedValue({
    requirements: REQUIREMENTS,
    sections: {
      responsibilities: ["Build checkout pages"],
      benefits: ["25 days holiday", "Pension"],
      applicationProcess: [],
      companyValues: ["Customers first"],
    },
    fit: jobFit,
  });
  vi.mocked(loadApplicationStatesAction).mockResolvedValue(
    signedIn ? {} : null,
  );
}

async function renderView() {
  render(await JobDetailView({ jobId: JOB_ID, criteria: null }));
}

beforeEach(() => {
  vi.clearAllMocks();
  stubFetch();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("job detail", () => {
  it("shows the verdict, badges, fit and requirements in one card", async () => {
    loads();
    await renderView();

    expect(screen.getByText("Strong match")).toBeTruthy();
    const badges = screen.getByRole("list", { name: "Fit" });
    expect(within(badges).getByText("Missing: Storybook")).toBeTruthy();
    const fitSection = screen.getByRole("region", { name: "How it fits you" });
    expect(within(fitSection).getByRole("table")).toBeTruthy();
    expect(
      within(fitSection)
        .getByRole("link", { name: "add it to your Profile" })
        .getAttribute("href"),
    ).toBe("/profile");
    const asking = screen.getByRole("region", { name: "Requirements" });
    expect(within(asking).getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen
        .getByRole("link", { name: /Apply on Octopus Energy/ })
        .getAttribute("href"),
    ).toBe(job.applyUrl);
    expect(document.querySelectorAll('[data-slot="page-card"]')).toHaveLength(
      1,
    );
  });

  it("shows each section the advert has, in order, and leaves out empty ones", async () => {
    loads();
    await renderView();

    const headings: string[] = [];
    for (const heading of screen.getAllByRole("heading", { level: 2 })) {
      headings.push(heading.textContent ?? "");
    }
    expect(headings).toEqual([
      "How it fits you",
      "Responsibilities",
      "Requirements",
      "Benefits",
      "Values",
      "About this listing",
    ]);
    const benefits = screen.getByRole("region", { name: "Benefits" });
    expect(within(benefits).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("region", { name: "How to apply" })).toBeNull();
  });

  it("renders the provider description as text only", async () => {
    loads();
    await renderView();

    const about = screen.getByRole("region", { name: "About this listing" });
    expect(within(about).getByText(/Build <b>pages<\/b>\./)).toBeTruthy();
    expect(about.querySelector("b")).toBeNull();
  });

  it("shows a guest the job without the fit sections", async () => {
    loads({ jobFit: null, signedIn: false });
    await renderView();

    expect(
      screen.queryByRole("region", { name: "How it fits you" }),
    ).toBeNull();
    expect(screen.queryByText("Strong match")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Mark as applied" }),
    ).toBeNull();
    expect(screen.getByRole("region", { name: "Requirements" })).toBeTruthy();
  });

  it("asks a signed-in person without a Profile to set one up", async () => {
    loads({ jobFit: null });
    await renderView();

    expect(
      screen
        .getByRole("link", { name: "Set up my profile" })
        .getAttribute("href"),
    ).toBe("/profile");
  });

  it("shows the closed state and no apply link for a closed role", async () => {
    loads({ detail: { ...job, closed: true, applyUrl: null } });
    await renderView();

    expect(
      screen.getByRole("heading", { name: "This role has closed" }),
    ).toBeTruthy();
    expect(screen.getByText("Role closed")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Apply on/ })).toBeNull();
    expect(
      screen.queryByRole("region", { name: "How it fits you" }),
    ).toBeNull();
  });

  it("marks the job as applied and then offers the status", async () => {
    loads();
    fetchMock.mockResolvedValue(applicationSaved());
    await renderView();

    fireEvent.click(screen.getByRole("button", { name: "Mark as applied" }));

    await waitFor(() =>
      expect(
        screen.getByRole("combobox", {
          name: "Application status for Frontend Engineer at Octopus Energy",
        }),
      ).toBeTruthy(),
    );
    expect(sentBodies()).toEqual([{ status: "applied" }]);
    expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
  });

  it("hides the job as Not for me from the ⋯ menu", async () => {
    loads();
    fetchMock.mockResolvedValue(applicationSaved());
    await renderView();

    fireEvent.click(
      screen.getByRole("button", {
        name: "More actions for Frontend Engineer",
      }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Not for me" }));

    await waitFor(() =>
      expect(
        screen.getByText(/is hidden\. Find it under Not for me/),
      ).toBeTruthy(),
    );
    expect(sentBodies()).toEqual([{ reviewState: "dismissed" }]);
  });
});
