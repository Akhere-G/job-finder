import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadCoverageSummary } from "@/app/actions/coverage";
import CatalogueCoverage from "@/components/catalogue/CatalogueCoverage";
import { CoverageLine } from "@/components/catalogue/CoverageLine";

vi.mock("@/app/actions/coverage", () => ({ loadCoverageSummary: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));

const CHECKED_AT = "2026-12-06T11:00:00.000Z";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("CoverageLine", () => {
  it.each([
    [
      36,
      CHECKED_AT,
      "Searching 36 UK tech employers, checked 6 Dec 2026, 11:00 GMT.",
    ],
    [
      1,
      CHECKED_AT,
      "Searching 1 UK tech employer, checked 6 Dec 2026, 11:00 GMT.",
    ],
    [36, null, "Searching 36 UK tech employers."],
  ])(
    "describes %i employers checked at %s",
    (employerCount, checkedAt, text) => {
      const { container } = render(
        <CoverageLine employerCount={employerCount} checkedAt={checkedAt} />,
      );

      expect(container.textContent).toBe(text);
      expect(
        screen.getByRole("link", { name: /UK tech employer/ }),
      ).toHaveProperty("pathname", "/employers");
    },
  );

  it("shows nothing when no employers are covered", () => {
    const { container } = render(
      <CoverageLine employerCount={0} checkedAt={CHECKED_AT} />,
    );

    expect(container.textContent).toBe("");
  });
});

describe("CatalogueCoverage", () => {
  it("shows the stored coverage", async () => {
    vi.mocked(loadCoverageSummary).mockResolvedValue({
      employerCount: 36,
      checkedAt: CHECKED_AT,
    });

    render(await CatalogueCoverage());

    expect(
      screen.getByRole("link", { name: "36 UK tech employers" }),
    ).toBeDefined();
  });

  it("shows nothing and logs only the error class when coverage can't be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(loadCoverageSummary).mockRejectedValue(
      new TypeError("connection to postgres://secret failed"),
    );

    const { container } = render(<>{await CatalogueCoverage()}</>);

    expect(container.textContent).toBe("");
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ code: "COVERAGE_UNAVAILABLE", error: "TypeError" }),
    );
  });
});
