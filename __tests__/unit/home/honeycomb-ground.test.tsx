import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HoneycombGround } from "@/components/home/HoneycombGround";

const MAX_SVG_BYTES = 15 * 1024;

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

  it("stays under 15 KB of markup", () => {
    const svg = renderArt();

    expect(new TextEncoder().encode(svg.outerHTML).length).toBeLessThan(
      MAX_SVG_BYTES,
    );
  });

  it("draws the same cells on every render so the server and client agree", () => {
    const first = renderArt().outerHTML;
    cleanup();
    const second = renderArt().outerHTML;

    expect(second).toBe(first);
  });

  it("is a flat honeycomb with no animation", () => {
    const svg = renderArt();

    expect(svg.querySelectorAll("use").length).toBeGreaterThan(20);
    expect(svg.querySelectorAll("animate, animateTransform").length).toBe(0);
  });
});
