import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import ModalDialog from "@/components/ui/modal-dialog";

function DialogHarness() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Delete search
      </button>
      {open ? (
        <ModalDialog title="Delete this search?" onClose={() => setOpen(false)}>
          <p>Its runs and matches are deleted too.</p>
          <button type="button" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button type="button">Delete</button>
        </ModalDialog>
      ) : null}
    </>
  );
}

function openDialog() {
  render(<DialogHarness />);
  const opener = screen.getByRole("button", { name: "Delete search" });
  opener.focus();
  fireEvent.click(opener);
  return { opener, dialog: screen.getByRole("dialog") };
}

afterEach(() => {
  cleanup();
});

describe("ModalDialog", () => {
  it("is a modal named by its title", () => {
    const { dialog } = openDialog();

    expect(screen.getByRole("dialog", { name: "Delete this search?" })).toBe(
      dialog,
    );
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(
      screen.getByRole("heading", { level: 2, name: "Delete this search?" }),
    ).toBeTruthy();
  });

  it("moves focus to the first control when it opens", () => {
    openDialog();

    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Cancel" }),
    );
  });

  it("closes on Escape and returns focus to the opener", () => {
    const { opener } = openDialog();

    fireEvent.keyDown(screen.getByRole("button", { name: "Cancel" }), {
      key: "Escape",
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("wraps Tab from the last control to the first", () => {
    openDialog();
    const last = screen.getByRole("button", { name: "Delete" });
    last.focus();

    fireEvent.keyDown(last, { key: "Tab" });

    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Cancel" }),
    );
  });

  it("wraps Shift+Tab from the first control to the last", () => {
    openDialog();

    fireEvent.keyDown(screen.getByRole("button", { name: "Cancel" }), {
      key: "Tab",
      shiftKey: true,
    });

    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Delete" }),
    );
  });
});
