import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UndoToast } from "@/components/ui/toast";

afterEach(() => {
  cleanup();
});

describe("UndoToast", () => {
  it("announces its message in a status region", () => {
    render(<UndoToast message="Job removed from Saved." onUndo={vi.fn()} />);

    expect(screen.getByRole("status").textContent).toContain(
      "Job removed from Saved.",
    );
  });

  it("calls onUndo once when Undo is pressed", () => {
    const onUndo = vi.fn();
    render(<UndoToast message="Job removed from Saved." onUndo={onUndo} />);

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("shows no Undo button without onUndo", () => {
    render(<UndoToast message="Search saved." />);

    expect(screen.getByRole("status").textContent).toContain("Search saved.");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
