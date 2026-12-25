import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResultsFocus } from "@/components/search/ResultsFocus";
import { SortResultsForm } from "@/components/search/SortResultsForm";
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

function Results({ page }: { page: number }) {
  return (
    <>
      {Array.from({ length: 40 }, (_, index) => (
        <h2 key={index} id={`result-${index}`} tabIndex={-1}>
          Job {index}
        </h2>
      ))}
      <ResultsFocus page={page} />
    </>
  );
}

describe("results controls", () => {
  it("goes to the first page of the chosen sort as soon as it changes", () => {
    render(
      <SortResultsForm criteria={criteria} view={{ sort: "best", page: 3 }} />,
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Sort by" }), {
      target: { value: "salary" },
    });

    expect(push).toHaveBeenCalledWith(
      resultsHref(criteria, { sort: "salary", page: 1 }),
      { scroll: false },
    );
  });

  it("moves focus to the first new result only when more results were added", () => {
    const { rerender } = render(<Results page={1} />);
    expect(document.activeElement).toBe(document.body);

    rerender(<Results page={2} />);
    expect(document.activeElement?.id).toBe("result-20");

    rerender(<Results page={1} />);
    expect(document.activeElement?.id).toBe("result-20");
  });
});
