import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import Page from "../../app/page";

afterEach(cleanup);

describe("landing page", () => {
  it("leads with the promise and one primary action to search", () => {
    render(<Page />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Spend less time searching. Find more worth pursuing.",
      }),
    ).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Start a search" }).getAttribute("href"),
    ).toBe("/search");
    expect(screen.getByText("No account needed to search.")).toBeDefined();
  });

  it("shows example results that are labelled and never link", () => {
    render(<Page />);

    const example = screen.getByRole("region", {
      name: "What a result looks like",
    });
    expect(within(example).getAllByText("Example").length).toBeGreaterThan(1);
    expect(within(example).getAllByText("Example employer")).toHaveLength(2);
    expect(within(example).queryAllByRole("link")).toHaveLength(0);
  });

  it("explains how it works where the footer link points", () => {
    render(<Page />);

    const how = screen.getByRole("region", { name: "How it works" });
    expect(how.id).toBe("how-it-works");
    expect(
      screen
        .getByRole("link", { name: "See how it works" })
        .getAttribute("href"),
    ).toBe("#how-it-works");
    expect(within(how).getAllByRole("heading", { level: 3 })).toHaveLength(3);
  });

  it("says what the person controls", () => {
    render(<Page />);

    const control = screen.getByRole("region", { name: "What you control" });
    for (const point of [
      "Only what you ask for.",
      "The employer's own posting.",
    ]) {
      expect(within(control).getByText(point)).toBeDefined();
    }
  });
});
