import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BeeMark } from "@/components/ui/bee-mark";

afterEach(() => {
  cleanup();
});

describe("BeeMark", () => {
  it("draws the monogram logo as decoration at the size it is given", () => {
    const { container } = render(<BeeMark size={44} />);

    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("data-slot")).toBe("bee-mark");
    expect(svg?.getAttribute("width")).toBe("44");
    expect(svg?.getAttribute("height")).toBe("44");
  });

  it("takes its colours from the theme tokens", () => {
    const { container } = render(<BeeMark />);

    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});
