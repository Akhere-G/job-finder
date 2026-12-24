import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Badge, ExampleTag } from "@/components/ui/badge";
import { ReasonChips } from "@/components/ui/reason-chips";

const TONES = ["gold", "sage", "grey", "red", "outline"] as const;

afterEach(() => {
  cleanup();
});

describe("Badge", () => {
  it("renders its text in every tone", () => {
    for (const tone of TONES) {
      render(<Badge tone={tone}>{`Status ${tone}`}</Badge>);

      expect(screen.getByText(`Status ${tone}`)).toBeTruthy();
    }
  });

  it("renders its text with the default tone", () => {
    render(<Badge>Applied</Badge>);

    expect(screen.getByText("Applied")).toBeTruthy();
  });
});

describe("ExampleTag", () => {
  it("renders the text Example", () => {
    render(<ExampleTag />);

    expect(screen.getByText("Example", { exact: true })).toBeTruthy();
  });
});

describe("ReasonChips", () => {
  it("renders each reason as a list item in order", () => {
    render(
      <ReasonChips reasons={["Title matches Backend", "Remote in the UK"]} />,
    );

    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    const texts: string[] = [];
    for (const item of items) {
      texts.push(item.textContent ?? "");
    }
    expect(texts).toEqual(["Title matches Backend", "Remote in the UK"]);
  });

  it("renders no list when there are no reasons", () => {
    render(<ReasonChips reasons={[]} />);

    expect(screen.queryByRole("list")).toBeNull();
  });
});
