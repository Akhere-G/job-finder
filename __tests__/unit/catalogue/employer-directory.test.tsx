import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadEmployerDirectory } from "@/app/actions/coverage";
import EmployerDirectory from "@/components/catalogue/EmployerDirectory";
import {
  DEFAULT_DIRECTORY_QUERY,
  DIRECTORY_PAGE_SIZE,
  type DirectoryEmployer,
  type DirectoryJob,
  type DirectoryQuery,
} from "@/lib/domain/employer-browse";

vi.mock("@/app/actions/coverage", () => ({ loadEmployerDirectory: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));

const CHECKED_AT = "2026-12-06T11:00:00.000Z";

function job(overrides: Partial<DirectoryJob> = {}): DirectoryJob {
  return {
    jobId: "job-1",
    title: "Software Engineer",
    locationText: "London",
    applyUrl: null,
    workMode: "in_office",
    locationScope: "uk",
    jobLocationKeys: ["london"],
    seniority: "mid",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    firstSeenAt: "2026-12-01T09:00:00.000Z",
    skills: [],
    ...overrides,
  };
}

function employer(
  overrides: Partial<DirectoryEmployer> & { name: string },
): DirectoryEmployer {
  return {
    employerId: overrides.name.toLowerCase(),
    websiteUrl: null,
    lastCheckedAt: CHECKED_AT,
    sector: null,
    sizeBand: "unknown",
    sponsorRegister: null,
    jobs: [],
    ...overrides,
  };
}

async function renderDirectory(overrides: Partial<DirectoryQuery> = {}) {
  render(
    await EmployerDirectory({
      query: { ...DEFAULT_DIRECTORY_QUERY, ...overrides },
    }),
  );
}

function rowTexts() {
  return within(screen.getByRole("list", { name: "Employers" }))
    .getAllByRole("listitem")
    .map((row) => row.textContent);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("EmployerDirectory", () => {
  it("lists each employer with what its open UK roles offer", async () => {
    vi.mocked(loadEmployerDirectory).mockResolvedValue([
      employer({
        name: "Acme",
        websiteUrl: "https://acme.example/",
        jobs: [
          job({
            workMode: "remote",
            salaryMax: 95_000,
            salaryCurrency: "GBP",
            salaryPeriod: "year",
            skills: ["TypeScript", "React"],
          }),
          job({ workMode: "hybrid", skills: ["TypeScript"] }),
        ],
      }),
      employer({
        name: "Beta",
        websiteUrl: "http://beta.example/",
        lastCheckedAt: null,
        jobs: [job()],
      }),
      employer({ name: "Gamma" }),
    ]);

    await renderDirectory();

    expect(screen.getByRole("status").textContent).toBe("3 employers");
    expect(rowTexts()).toEqual([
      "AcmeSize not provided2 open UK roles1 remote · 1 hybrid1 shows pay, up to £95,000 a yearSkills: TypeScript, ReactChecked 6 Dec 2026, 11:00 GMT",
      "BetaSize not provided1 open UK role1 in officeNot checked yet",
      "GammaSize not providedNo open UK roles right nowChecked 6 Dec 2026, 11:00 GMT",
    ]);
    expect(screen.getByRole("link", { name: "Acme" })).toHaveProperty(
      "pathname",
      "/employers/acme",
    );
    expect(screen.getByRole("link", { name: "Beta" })).toHaveProperty(
      "pathname",
      "/employers/beta",
    );
    expect(
      screen.queryByRole("navigation", { name: "Employer pages" }),
    ).toBeNull();
    expect(screen.queryByText(/searches the public job boards/)).toBeNull();
    expect(
      screen
        .getByRole("list", { name: "Employers" })
        .closest("[data-slot=page-card]"),
    ).not.toBeNull();
  });

  it("shows each employer's sector, size and sponsor register check", async () => {
    vi.mocked(loadEmployerDirectory).mockResolvedValue([
      employer({
        name: "Acme",
        sector: "fintech",
        sizeBand: "scaleup",
        sponsorRegister: { listed: true, checkedOn: "2026-12-26" },
      }),
      employer({
        name: "Beta",
        sponsorRegister: { listed: false, checkedOn: "2026-12-26" },
      }),
    ]);

    await renderDirectory();

    const [acme, beta] = rowTexts();
    expect(acme).toContain("Fintech · 50–249 people");
    expect(acme).toContain(
      "On the UK visa sponsor register (checked 26 Dec 2026)",
    );
    expect(beta).toContain("Size not provided");
    expect(beta).not.toContain("sponsor register");

    const form = screen.getByRole("search", { name: "Filter employers" });
    expect(
      within(form).getByRole("combobox", { name: "Sector" }),
    ).toBeDefined();
    expect(
      within(form).getByRole("radio", { name: "50–249 people" }),
    ).toBeDefined();
    expect(
      within(form).getByRole("checkbox", {
        name: "On the visa sponsor register",
      }),
    ).toBeDefined();
  });

  it("offers the sponsor filter only once some employer is on the register", async () => {
    vi.mocked(loadEmployerDirectory).mockResolvedValue([
      employer({ name: "Acme" }),
    ]);

    await renderDirectory();

    expect(
      screen.queryByRole("checkbox", { name: "On the visa sponsor register" }),
    ).toBeNull();
  });

  it("marks the current sort and keeps the filters in the sort links", async () => {
    vi.mocked(loadEmployerDirectory).mockResolvedValue([
      employer({ name: "Acme", jobs: [job({ workMode: "remote" })] }),
    ]);

    await renderDirectory({ remote: true, sort: "roles" });

    const sorts = screen.getByRole("navigation", { name: "Sort employers" });
    expect(
      within(sorts).getByRole("link", { name: "Most open roles" }),
    ).toHaveProperty("ariaCurrent", "true");
    expect(
      within(sorts).getByRole("link", { name: "Highest pay" }),
    ).toHaveProperty("search", "?remote=1&sort=pay");
    expect(screen.getByRole("status").textContent).toBe(
      "1 of 1 employers match",
    );
    expect(rowTexts()[0]).toContain("1 of 1 open UK roles match");
  });

  it("fills the filter form from the query and lists the catalogue's towns and skills", async () => {
    vi.mocked(loadEmployerDirectory).mockResolvedValue([
      employer({
        name: "Acme",
        jobs: [job({ jobLocationKeys: ["manchester"], skills: ["Python"] })],
      }),
    ]);

    await renderDirectory({ location: "manchester", sort: "pay" });

    const form = screen.getByRole("search", { name: "Filter employers" });
    expect(form.getAttribute("method")).toBe("get");
    expect(
      within(form).getByRole("combobox", { name: "Location" }),
    ).toHaveProperty("value", "manchester");
    expect(
      within(form).getByRole("option", { name: "Manchester" }),
    ).toBeDefined();
    expect(
      form.querySelector('input[type="hidden"][name="sort"]'),
    ).toHaveProperty("value", "pay");
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveProperty(
      "search",
      "?sort=pay",
    );
  });

  it("pages the list", async () => {
    const employers: DirectoryEmployer[] = [];
    for (let index = 0; index < DIRECTORY_PAGE_SIZE + 1; index += 1) {
      employers.push(
        employer({ name: `Employer ${String(index).padStart(2, "0")}` }),
      );
    }
    vi.mocked(loadEmployerDirectory).mockResolvedValue(employers);

    await renderDirectory({ page: 2 });

    const pages = screen.getByRole("navigation", { name: "Employer pages" });
    const pagesCard = pages.closest("[data-slot=page-card]");
    expect(pagesCard).not.toBeNull();
    expect(pagesCard?.querySelector("ul, ol") ?? null).toBeNull();
    expect(within(pages).getByText("Page 2 of 2")).toBeDefined();
    expect(
      within(pages).getByRole("link", { name: "Previous page" }),
    ).toHaveProperty("search", "");
    expect(within(pages).queryByRole("link", { name: "Next page" })).toBeNull();
    expect(rowTexts()).toHaveLength(1);
  });

  it("offers to clear the filters when no employer matches", async () => {
    vi.mocked(loadEmployerDirectory).mockResolvedValue([
      employer({ name: "Acme", jobs: [job()] }),
    ]);

    await renderDirectory({ skill: "Cobol" });

    expect(
      screen.getByRole("heading", { name: "No employers match these filters" }),
    ).toBeDefined();
    expect(
      screen.getAllByRole("link", { name: "Clear filters" })[0],
    ).toHaveProperty("pathname", "/employers");
    expect(screen.queryByRole("list", { name: "Employers" })).toBeNull();
  });

  it("says so when no employers are being searched", async () => {
    vi.mocked(loadEmployerDirectory).mockResolvedValue([]);

    await renderDirectory();

    expect(
      screen.getByRole("heading", {
        name: "No employers are being searched right now",
      }),
    ).toBeDefined();
    expect(screen.getByRole("link", { name: "Search jobs" })).toHaveProperty(
      "pathname",
      "/search",
    );
    expect(screen.queryByRole("list", { name: "Employers" })).toBeNull();
  });

  it("offers a retry and logs only the error class when the list can't be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(loadEmployerDirectory).mockRejectedValue(new RangeError("boom"));

    await renderDirectory({ remote: true });

    expect(screen.getByRole("alert").textContent).toContain(
      "We couldn't load the employer list",
    );
    expect(screen.getByRole("link", { name: "Try again" })).toHaveProperty(
      "search",
      "?remote=1",
    );
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ code: "COVERAGE_UNAVAILABLE", error: "RangeError" }),
    );
  });
});
