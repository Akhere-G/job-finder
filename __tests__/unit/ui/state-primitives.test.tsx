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
