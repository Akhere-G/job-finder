import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Accordion } from "@/components/ui/accordion";
import { PageCard, PageCardSection } from "@/components/ui/page-card";
import { PageHero, PageHeroSkeleton } from "@/components/ui/page-hero";
import { RowList } from "@/components/ui/row-list";

afterEach(() => {
  cleanup();
});

describe("PageCard", () => {
  it("names each section by its heading", () => {
    render(
      <PageCard>
        <PageCardSection heading="How it fits you">
          <p>Title matches.</p>
        </PageCardSection>
        <PageCardSection heading="About this listing" headingLevel={3}>
          <p>From Greenhouse.</p>
        </PageCardSection>
      </PageCard>,
    );

    expect(
      screen.getByRole("region", { name: "How it fits you" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 3, name: "About this listing" }),
    ).toBeTruthy();
  });
});

describe("RowList", () => {
  it("renders each child as one list item", () => {
    render(
      <RowList label="Saved jobs">
        <span key="a">Backend Engineer</span>
        <span key="b">Frontend Engineer</span>
      </RowList>,
    );

    const list = screen.getByRole("list", { name: "Saved jobs" });
    expect(list.querySelectorAll(":scope > li")).toHaveLength(2);
  });
});

describe("Accordion", () => {
  function renderAccordion(defaultOpen: boolean) {
    const { container } = render(
      <Accordion
        title="Today"
        meta="Thu 25 Dec"
        count="6 new"
        countTone="new"
        defaultOpen={defaultOpen}
      >
        <p>Backend Engineer</p>
      </Accordion>,
    );
    const details = container.querySelector("details");
    if (!details) {
      throw new Error("Accordion should render a details element");
    }
    return details;
  }

  it("shows the title, meta and count in its summary", () => {
    const details = renderAccordion(true);

    const summary = details.querySelector("summary");
    expect(summary?.textContent).toContain("Today");
    expect(summary?.textContent).toContain("Thu 25 Dec");
    expect(summary?.textContent).toContain("6 new");
    expect(summary?.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("uses a native disclosure so its state is announced", () => {
    const details = renderAccordion(false);

    expect(details.open).toBe(false);
    const summary = details.querySelector("summary");
    if (!summary) {
      throw new Error("Accordion should render a summary element");
    }
    fireEvent.click(summary);
    expect(details.open).toBe(true);
  });

  it("starts open when asked", () => {
    expect(renderAccordion(true).open).toBe(true);
  });
});

describe("RowList ordered", () => {
  it("renders an ordered list when the order means a ranking", () => {
    render(
      <RowList label="Ranked jobs" ordered>
        <span key="a">Backend Engineer</span>
      </RowList>,
    );

    expect(screen.getByRole("list", { name: "Ranked jobs" }).tagName).toBe(
      "OL",
    );
  });
});

describe("PageHero", () => {
  it("draws no decorative art beside the title", () => {
    const { container } = render(<PageHero title="Search" lede="Find roles" />);

    expect(container.querySelector("[aria-hidden='true']")).toBeNull();
  });
});

describe("PageHeroSkeleton", () => {
  it("holds the hero's place without announcing a heading", () => {
    const { container } = render(<PageHeroSkeleton lede />);

    const hero = container.querySelector('[data-slot="page-hero"]');
    expect(hero?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(hero?.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
  });
});
