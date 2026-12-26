import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { loadDirectoryEmployer } from "@/app/actions/coverage";
import EmployerDetail from "@/components/catalogue/EmployerDetail";
import {
  DIRECTORY_PAGE_SIZE,
  type DirectoryEmployer,
  type DirectoryJob,
} from "@/lib/domain/employer-browse";

vi.mock("@/app/actions/coverage", () => ({ loadDirectoryEmployer: vi.fn() }));
vi.mock("@/app/actions/application-states", () => ({
  loadApplicationStatesAction: vi.fn(),
}));
vi.mock("next/server", () => ({ connection: vi.fn() }));

const EMPLOYER_ID = "8f0c2a3e-4b5d-4c6e-9f70-8a9b0c1d2e3f";

function job(overrides: Partial<DirectoryJob> = {}): DirectoryJob {
  return {
    jobId: "job-1",
    title: "Backend Engineer",
    locationText: "Manchester, UK",
    applyUrl: "https://jobs.example/1",
    workMode: "hybrid",
    locationScope: "uk",
    jobLocationKeys: ["manchester"],
    seniority: "senior",
    salaryMin: 70_000,
    salaryMax: 90_000,
    salaryCurrency: "GBP",
    salaryPeriod: "year",
    firstSeenAt: "2026-12-01T09:00:00.000Z",
    skills: [],
    ...overrides,
  };
}

function employer(
  overrides: Partial<DirectoryEmployer> = {},
): DirectoryEmployer {
  return {
    employerId: EMPLOYER_ID,
    name: "Acme",
    websiteUrl: "https://acme.example/",
    lastCheckedAt: "2026-12-06T11:00:00.000Z",
    sector: "fintech",
    sizeBand: "midsize",
    sponsorRegister: { listed: true, checkedOn: "2026-12-26" },
    jobs: [job()],
    ...overrides,
  };
}

async function renderDetail(page = 1) {
  render(await EmployerDetail({ employerId: EMPLOYER_ID, page }));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("EmployerDetail", () => {
  it("names the employer and lists its open roles as job rows", async () => {
    vi.mocked(loadDirectoryEmployer).mockResolvedValue(employer());
    vi.mocked(loadApplicationStatesAction).mockResolvedValue(null);

    await renderDetail();

    expect(
      screen.getByRole("heading", { level: 1, name: "Acme" }),
    ).toBeDefined();
    expect(screen.getByText("Fintech · 250–999 people")).toBeDefined();
    expect(
      screen.getByText("On the UK visa sponsor register (checked 26 Dec 2026)"),
    ).toBeDefined();
    expect(screen.getByRole("link", { name: /Website/ })).toHaveProperty(
      "href",
      "https://acme.example/",
    );
    expect(screen.getByRole("link", { name: /All employers/ })).toHaveProperty(
      "pathname",
      "/employers",
    );

    const roles = screen.getByRole("list", { name: "Open roles at Acme" });
    const row = within(roles).getByRole("article");
    expect(
      within(row).getByRole("link", { name: "Backend Engineer" }),
    ).toHaveProperty("pathname", "/jobs/job-1");
    expect(row.textContent).toContain("Manchester, UK");
    expect(row.textContent).toContain("Hybrid");
    expect(row.textContent).toContain("£70,000–£90,000 per year");
    expect(loadApplicationStatesAction).toHaveBeenCalledWith(["job-1"]);
  });

  it("pages the roles", async () => {
    const roles: DirectoryJob[] = [];
    for (let index = 0; index < DIRECTORY_PAGE_SIZE + 1; index += 1) {
      roles.push(job({ jobId: `job-${index}`, title: `Role ${index}` }));
    }
    vi.mocked(loadDirectoryEmployer).mockResolvedValue(
      employer({ jobs: roles }),
    );
    vi.mocked(loadApplicationStatesAction).mockResolvedValue(null);

    await renderDetail(2);

    const pages = screen.getByRole("navigation", { name: "Role pages" });
    expect(within(pages).getByText("Page 2 of 2")).toBeDefined();
    expect(
      within(pages).getByRole("link", { name: "Previous page" }),
    ).toHaveProperty("pathname", `/employers/${EMPLOYER_ID}`);
  });

  it("says so when the employer has no open UK roles", async () => {
    vi.mocked(loadDirectoryEmployer).mockResolvedValue(employer({ jobs: [] }));
    vi.mocked(loadApplicationStatesAction).mockResolvedValue(null);

    await renderDetail();

    expect(
      screen.getByRole("heading", { name: "No open UK roles right now" }),
    ).toBeDefined();
    expect(screen.getByRole("link", { name: "Search jobs" })).toHaveProperty(
      "pathname",
      "/search",
    );
  });

  it("says so when the employer is not in the catalogue", async () => {
    vi.mocked(loadDirectoryEmployer).mockResolvedValue(null);

    await renderDetail();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "We couldn't find that employer",
      }),
    ).toBeDefined();
    expect(
      screen.getByRole("link", { name: "See all employers" }),
    ).toHaveProperty("pathname", "/employers");
  });

  it("offers a retry and logs only the error class when the employer can't be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(loadDirectoryEmployer).mockRejectedValue(new RangeError("boom"));

    await renderDetail();

    expect(screen.getByRole("alert").textContent).toContain(
      "We couldn't load this employer",
    );
    expect(screen.getByRole("link", { name: "Try again" })).toHaveProperty(
      "pathname",
      `/employers/${EMPLOYER_ID}`,
    );
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ code: "COVERAGE_UNAVAILABLE", error: "RangeError" }),
    );
  });
});
