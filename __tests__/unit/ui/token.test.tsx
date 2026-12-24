import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Token } from "@/components/ui/token";

afterEach(() => {
  cleanup();
});

describe("Token", () => {
  it("shows its label with a remove button named after it", () => {
    render(<Token label="TypeScript" onRemove={vi.fn()} />);

    expect(screen.getByText("TypeScript")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Remove TypeScript" })
        .getAttribute("type"),
    ).toBe("button");
  });

  it("calls onRemove once when the remove button is pressed", () => {
    const onRemove = vi.fn();
    render(<Token label="React" onRemove={onRemove} />);

    fireEvent.click(screen.getByRole("button", { name: "Remove React" }));

    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("renders an injected label as text", () => {
    const label = "<img src=x onerror=alert(1)>";
    const { container } = render(<Token label={label} onRemove={vi.fn()} />);

    expect(
      screen.getByRole("button", { name: `Remove ${label}` }),
    ).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
  });
});
