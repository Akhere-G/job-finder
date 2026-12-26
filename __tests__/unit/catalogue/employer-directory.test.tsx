import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadEmployerDirectory } from "@/app/actions/coverage";
import EmployerDirectory from "@/components/catalogue/EmployerDirectory";

vi.mock("@/app/actions/coverage", () => ({ loadEmployerDirectory: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));

const CHECKED_AT = "2026-12-06T11:00:00.000Z";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("EmployerDirectory", () => {
  it("lists each employer with its open UK roles and last check", async () => {
    vi.mocked(loadEmployerDirectory).mockResolvedValue([
      {
        employerId: "1",
        name: "Acme",
        websiteUrl: "https://acme.example/",
        openUkJobCount: 12,
        lastCheckedAt: CHECKED_AT,
      },
      {
        employerId: "2",
        name: "Beta",
        websiteUrl: "http://beta.example/",
        openUkJobCount: 1,
        lastCheckedAt: null,
      },
      {
        employerId: "3",
        name: "Gamma",
        websiteUrl: null,
        openUkJobCount: 0,
        lastCheckedAt: CHECKED_AT,
      },
    ]);

    render(await EmployerDirectory());

    expect(
      screen.getByText(
        "BuzzScout searches the public job boards of these 3 UK tech employers.",
      ),
    ).toBeDefined();
    const rows = within(
      screen.getByRole("list", { name: "Employers" }),
    ).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Acme12 open UK rolesChecked 6 Dec 2026, 11:00 GMT",
      "Beta1 open UK roleNot checked yet",
      "GammaNo open UK roles right nowChecked 6 Dec 2026, 11:00 GMT",
    ]);
    expect(screen.getByRole("link", { name: "Acme" })).toHaveProperty(
      "href",
      "https://acme.example/",
    );
    expect(screen.queryByRole("link", { name: "Beta" })).toBeNull();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
  });

  it("says so when no employers are being searched", async () => {
    vi.mocked(loadEmployerDirectory).mockResolvedValue([]);

    render(await EmployerDirectory());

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

    render(await EmployerDirectory());

    expect(screen.getByRole("alert").textContent).toContain(
      "We couldn't load the employer list",
    );
    expect(screen.getByRole("link", { name: "Try again" })).toHaveProperty(
      "pathname",
      "/employers",
    );
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ code: "COVERAGE_UNAVAILABLE", error: "RangeError" }),
    );
  });
});
