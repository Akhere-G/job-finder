import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RefineResultsForm } from "@/components/search/RefineResultsForm";
import {
  ResultsCount,
  ResultsStatusProvider,
} from "@/components/search/ResultsStatus";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { resultsHref } from "@/lib/search/result-view";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  cleanup();
  push.mockClear();
});

const criteria = searchCriteriaSchema.parse({
  roles: [{ title: "Backend Engineer" }],
  location: "london",
  workMode: "hybrid",
});
const view = { sort: "newest" as const, page: 2 };

function renderForm() {
  return render(
    <RefineResultsForm criteria={criteria} view={view} idPrefix="refine" />,
  );
}

describe("RefineResultsForm", () => {
  it("is a search form for /jobs showing the current criteria", () => {
    renderForm();

    const form = screen.getByRole("form", { name: "Refine results" });
    expect(form.getAttribute("method")).toBe("get");
    expect(form.getAttribute("action")).toBe("/jobs");
    expect(screen.getByLabelText("Location")).toHaveProperty("value", "london");
    expect(screen.getByLabelText("Work mode")).toHaveProperty(
      "value",
      "hybrid",
    );
    expect(screen.getByLabelText("Level (optional)")).toHaveProperty(
      "value",
      "",
    );
    expect(screen.getByRole("button", { name: "Update results" })).toBeTruthy();
  });

  it("goes to the first page of the new results as soon as a choice changes", () => {
    renderForm();

    fireEvent.change(screen.getByLabelText("Work mode"), {
      target: { value: "remote" },
    });

    expect(push).toHaveBeenCalledWith(
      resultsHref(
        { ...criteria, workMode: "remote" },
        { sort: "newest", page: 1 },
      ),
      { scroll: false },
    );
  });

  it("waits for the salary to be submitted and shows its error without leaving", () => {
    renderForm();
    const salary = screen.getByLabelText("Minimum salary (optional)");

    fireEvent.change(salary, { target: { value: "lots" } });
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Update results" }));

    expect(push).not.toHaveBeenCalled();
    expect(salary.getAttribute("aria-invalid")).toBe("true");
    expect(salary.getAttribute("aria-describedby")).toContain(
      "refine-minSalary-error",
    );
  });
});

describe("ResultsStatus", () => {
  it("announces the latest count from the results in one lasting region", () => {
    const { rerender } = render(
      <ResultsStatusProvider>
        <ResultsCount value="25 matches" />
      </ResultsStatusProvider>,
    );
    const region = screen.getByRole("status");
    expect(region.textContent).toBe("25 matches");

    rerender(
      <ResultsStatusProvider>
        <ResultsCount value="Top 20 of 40 matches" />
      </ResultsStatusProvider>,
    );
    expect(screen.getByRole("status")).toBe(region);
    expect(region.textContent).toBe("Top 20 of 40 matches");
  });
});
