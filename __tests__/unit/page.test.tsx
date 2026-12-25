import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import Page from "../../app/page";

vi.mock("@/components/catalogue/CatalogueCoverage", () => ({
  default: () => <p>Catalogue coverage</p>,
}));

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
    expect(
      screen
        .getByRole("link", { name: "See how it works" })
        .getAttribute("href"),
    ).toBe(`#${how.id}`);
  });
});

it("shows the catalogue coverage below the calls to action", () => {
  render(<Page />);
  expect(screen.getByText("Catalogue coverage")).toBeDefined();
});

it("draws the honeycomb art once, hidden from assistive technology", () => {
  const { container } = render(<Page />);
  const art = container.querySelectorAll("svg[data-slot='honeycomb-ground']");
  expect(art).toHaveLength(1);
  expect(art[0].getAttribute("aria-hidden")).toBe("true");
});
