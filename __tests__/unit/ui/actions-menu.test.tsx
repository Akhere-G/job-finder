import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ActionsMenu,
  type ActionsMenuItem,
} from "@/components/ui/actions-menu";

afterEach(() => {
  cleanup();
});

function renderMenu(onSelect = vi.fn()) {
  const items: ActionsMenuItem[] = [
    { kind: "link", label: "View job", href: "/jobs/1" },
    {
      kind: "link",
      label: "Apply on employer",
      href: "https://boards.example.com/1",
      external: true,
    },
    { kind: "button", label: "Not for me", onSelect, tone: "danger" },
  ];
  render(
    <div>
      <ActionsMenu label="More actions for Backend Engineer" items={items} />
      <p>Outside</p>
    </div>,
  );
  return {
    trigger: screen.getByRole("button", {
      name: "More actions for Backend Engineer",
    }),
    onSelect,
  };
}

function focused(): string {
  return document.activeElement?.textContent ?? "";
}

describe("ActionsMenu", () => {
  it("is a closed menu button until it is opened", () => {
    const { trigger } = renderMenu();

    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens on click and focuses the first item", () => {
    const { trigger } = renderMenu();

    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("menuitem")).toHaveLength(3);
    expect(focused()).toBe("View job");
  });

  it("moves focus with the arrow keys, wrapping at both ends, and with Home and End", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);
    const menu = screen.getByRole("menu");

    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(focused()).toContain("Apply on employer");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(focused()).toBe("Not for me");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(focused()).toBe("View job");
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(focused()).toBe("Not for me");
    fireEvent.keyDown(menu, { key: "Home" });
    expect(focused()).toBe("View job");
    fireEvent.keyDown(menu, { key: "End" });
    expect(focused()).toBe("Not for me");
  });

  it("opens on ArrowUp with the last item focused", () => {
    const { trigger } = renderMenu();

    fireEvent.keyDown(trigger, { key: "ArrowUp" });

    expect(focused()).toBe("Not for me");
  });

  it("closes on Escape and returns focus to the button", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);

    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes when the person clicks outside it", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);

    fireEvent.pointerDown(screen.getByText("Outside"));

    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("runs a button item, closes and returns focus to the button", () => {
    const { trigger, onSelect } = renderMenu();
    fireEvent.click(trigger);

    fireEvent.click(screen.getByRole("menuitem", { name: "Not for me" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("opens an external link in a new tab and says so", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);

    const external = screen.getByRole("menuitem", {
      name: /Apply on employer.*opens in a new tab/,
    });

    expect(external.getAttribute("href")).toBe("https://boards.example.com/1");
    expect(external.getAttribute("target")).toBe("_blank");
    expect(external.getAttribute("rel")).toBe("noopener noreferrer");
    expect(external.textContent).toContain("↗");
  });

  it("keeps only one item in the Tab order", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);

    const tabbable = screen
      .getAllByRole("menuitem")
      .filter((item) => item.tabIndex === 0);

    expect(tabbable).toHaveLength(1);
  });
});
