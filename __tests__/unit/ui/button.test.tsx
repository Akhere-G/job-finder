import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Button, buttonVariants } from "@/components/ui/button";

const VARIANTS = ["primary", "secondary", "ghost", "quiet", "danger"] as const;

afterEach(() => {
  cleanup();
});

describe("Button", () => {
  it("renders the primary variant by default", () => {
    render(<Button>Search</Button>);

    expect(screen.getByRole("button", { name: "Search" }).dataset.variant).toBe(
      "primary",
    );
  });

  it("marks each variant on the element", () => {
    for (const variant of VARIANTS) {
      render(<Button variant={variant}>{variant}</Button>);

      expect(
        screen.getByRole("button", { name: variant }).dataset.variant,
      ).toBe(variant);
    }
  });

  it("gives every variant its own styling", () => {
    const styles = new Set<string>();
    for (const variant of VARIANTS) {
      styles.add(buttonVariants({ variant }));
    }

    expect(styles.size).toBe(VARIANTS.length);
  });

  it("keeps the native disabled and aria-disabled attributes on the element", () => {
    render(
      <>
        <Button disabled>Native</Button>
        <Button aria-disabled="true">Announced</Button>
      </>,
    );

    expect(
      screen.getByRole("button", { name: "Native" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "Announced" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("renders a link with button styling through asChild", () => {
    render(
      <>
        <Button asChild>
          <a href="/search">Start a search</a>
        </Button>
        <Button>Search</Button>
      </>,
    );

    const link = screen.getByRole("link", { name: "Start a search" });
    expect(link.getAttribute("href")).toBe("/search");
    expect(link.dataset.variant).toBe("primary");
    expect(link.className).toBe(
      screen.getByRole("button", { name: "Search" }).className,
    );
  });
});
