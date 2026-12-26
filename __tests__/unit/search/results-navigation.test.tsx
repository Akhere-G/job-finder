import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ResultsBody,
  ResultsNavigationContext,
} from "@/components/search/ResultsNavigation";
import { ResultsToggles } from "@/components/search/ResultsToggles";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import type { ResultView } from "@/lib/search/result-view";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const criteria = searchCriteriaSchema.parse({
  roles: [{ title: "Frontend Engineer" }],
  location: "uk",
  workMode: "unspecified",
});
const view: ResultView = { sort: "best", showAll: false, page: 1 };

function renderResults(pending: { title: string } | null) {
  const navigate = vi.fn();
  render(
    <ResultsNavigationContext value={{ pending, navigate }}>
      <ResultsToggles criteria={criteria} view={view} personalised />
      <ResultsBody>
        <p>Ranked jobs</p>
      </ResultsBody>
    </ResultsNavigationContext>,
  );
  return navigate;
}

afterEach(cleanup);

describe("results navigation", () => {
  it("navigates through the shared transition when a sort is chosen", () => {
    const navigate = renderResults(null);

    fireEvent.click(screen.getByRole("button", { name: "Newest" }));

    expect(navigate).toHaveBeenCalledWith(
      expect.stringContaining("sort=newest"),
      "Re-sorting your results…",
    );
    expect(screen.getByText("Ranked jobs")).toBeTruthy();
  });

  it("disables the controls and shows Scout over skeleton rows while loading", () => {
    renderResults({ title: "Re-sorting your results…" });

    for (const name of ["Best fit", "Newest", "Highest pay", "Closest"]) {
      expect(
        screen.getByRole("button", { name }).hasAttribute("disabled"),
      ).toBe(true);
    }
    expect(
      screen.getByRole("heading", { name: "Re-sorting your results…" }),
    ).toBeTruthy();
    expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByText("Ranked jobs")).toBeNull();
  });
});
