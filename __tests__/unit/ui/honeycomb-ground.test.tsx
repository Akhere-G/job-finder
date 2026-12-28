import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HoneycombGround } from "@/components/ui/honeycomb-ground";

afterEach(cleanup);

function renderArt() {
  const { container } = render(<HoneycombGround />);
  const svg = container.querySelector("svg");
  if (!svg) throw new Error("No svg rendered");
  return svg;
}

describe("HoneycombGround", () => {
  it("is decorative and hidden from assistive technology", () => {
    const svg = renderArt();

    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.textContent).toBe("");
  });

  it("draws nothing until it knows the page size, so the server and client agree", () => {
    const svg = renderArt();

    expect(svg.querySelectorAll("use")).toHaveLength(0);
  });

  it("has no animation", () => {
    const svg = renderArt();

    expect(svg.querySelectorAll("animate, animateTransform").length).toBe(0);
  });
});
