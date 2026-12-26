import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ScoutIllustration } from "@/components/ui/scout-illustration";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { StateBlock } from "@/components/ui/state-block";

afterEach(() => {
  cleanup();
});

describe("ScoutIllustration", () => {
  it.each(["rest", "happy", "searching", "worried"] as const)(
    "draws the %s mood as decoration only",
    (mood) => {
      const { container } = render(<ScoutIllustration mood={mood} />);

      const svg = container.querySelector("svg");
      expect(svg?.getAttribute("aria-hidden")).toBe("true");
      expect(svg?.getAttribute("data-mood")).toBe(mood);
    },
  );

  it("draws a different Scout for each mood", () => {
    const drawings = new Set<string>();
    for (const mood of ["rest", "happy", "searching", "worried"] as const) {
      const { container } = render(<ScoutIllustration mood={mood} />);
      drawings.add(container.innerHTML.replace(/data-mood="\w+"/, ""));
      cleanup();
    }

    expect(drawings.size).toBe(4);
  });

  it("keeps the round Scout's proportions at any size", () => {
    const { container } = render(<ScoutIllustration size={100} />);

    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("width")).toBe("100");
    expect(svg?.getAttribute("height")).toBe("88");
  });

  it("takes its colours from the theme tokens", () => {
    const { container } = render(<ScoutIllustration mood="worried" />);

    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});

describe("StateBlock", () => {
  it("carries its meaning in the heading, with the mascot hidden", () => {
    const { container } = render(
      <StateBlock
        mood="worried"
        title="We couldn't load your jobs"
        actions={<button type="button">Try again</button>}
      >
        Check your connection and try again.
      </StateBlock>,
    );

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "We couldn't load your jobs",
      }),
    ).toBeTruthy();
    expect(
      screen.getByText("Check your connection and try again."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("renders its heading at the level it is given", () => {
    render(<StateBlock title="No jobs yet" headingLevel={3} />);

    expect(
      screen.getByRole("heading", { level: 3, name: "No jobs yet" }),
    ).toBeTruthy();
  });
});

describe("SkeletonRows", () => {
  it("announces one busy loading status and hides the placeholder rows", () => {
    const { container } = render(
      <SkeletonRows rows={3} label="Loading jobs" />,
    );

    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(status.textContent).toBe("Loading jobs");
    expect(
      container.querySelectorAll("[data-slot='skeleton-row']"),
    ).toHaveLength(3);
    expect(
      container
        .querySelector("[data-slot='skeleton-row']")
        ?.closest("[aria-hidden='true']"),
    ).toBeTruthy();
  });

  it("draws a trailing control placeholder when asked", () => {
    const { container } = render(<SkeletonRows rows={2} trailing />);

    expect(
      container.querySelectorAll("[data-slot='skeleton-trailing']"),
    ).toHaveLength(2);
  });
});
