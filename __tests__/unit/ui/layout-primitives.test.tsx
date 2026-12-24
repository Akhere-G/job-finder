import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Card } from "@/components/ui/card";
import { Hills } from "@/components/ui/hills";
import { SectionRow } from "@/components/ui/section-row";

afterEach(() => {
  cleanup();
});

describe("SectionRow", () => {
  it("renders its heading as an h2 by default with its content", () => {
    render(
      <SectionRow heading="Description">
        <p>From the employer posting.</p>
      </SectionRow>,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Description" }),
    ).toBeTruthy();
    expect(screen.getByText("From the employer posting.")).toBeTruthy();
  });

  it("renders its heading at the level it is given", () => {
    render(
      <SectionRow heading="Source and freshness" headingLevel={3}>
        <p>Greenhouse board</p>
      </SectionRow>,
    );

    expect(
      screen.getByRole("heading", { level: 3, name: "Source and freshness" }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });
});

describe("Card", () => {
  it("renders its content", () => {
    render(
      <Card>
        <p>Backend Engineer</p>
      </Card>,
    );

    expect(screen.getByText("Backend Engineer")).toBeTruthy();
  });
});

describe("Hills", () => {
  it("is hidden from assistive technology and holds no content", () => {
    const { container } = render(<Hills />);

    const hills = container.firstElementChild;
    expect(hills?.getAttribute("aria-hidden")).toBe("true");
    expect(hills?.textContent).toBe("");
  });
});
