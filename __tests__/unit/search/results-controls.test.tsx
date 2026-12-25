import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  RESULTS_HEADING_ID,
  ResultsFocus,
} from "@/components/search/ResultsFocus";

afterEach(cleanup);

function Results({ page }: { page: number }) {
  return (
    <>
      <h2 id={RESULTS_HEADING_ID} tabIndex={-1}>
        Results
      </h2>
      <ResultsFocus page={page} />
    </>
  );
}

describe("results focus", () => {
  it("moves focus to the results heading when the page changes, not on first load", () => {
    const { rerender } = render(<Results page={1} />);
    expect(document.activeElement).toBe(document.body);

    rerender(<Results page={2} />);
    expect(document.activeElement?.id).toBe(RESULTS_HEADING_ID);
  });
});
