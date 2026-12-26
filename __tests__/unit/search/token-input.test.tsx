import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TokenInput, { type TokenValue } from "@/components/search/TokenInput";
import { suggestRoles } from "@/lib/domain/role-suggestions";

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  cleanup();
});

function RoleInput({ initial = [] }: { initial?: string[] }) {
  const [value, setValue] = useState<TokenValue>({
    tokens: initial,
    draft: "",
  });
  return (
    <>
      <label htmlFor="roles">Roles</label>
      <TokenInput
        id="roles"
        name="roles"
        item="role"
        preserveCase
        suggest={suggestRoles}
        value={value}
        onChange={setValue}
        ref={() => {}}
      />
    </>
  );
}

function combobox() {
  return screen.getByRole("combobox", { name: "Roles" });
}

function type(text: string) {
  fireEvent.change(combobox(), { target: { value: text } });
}

function press(key: string) {
  fireEvent.keyDown(combobox(), { key });
}

function addedRoles(): string[] {
  const list = screen.queryByRole("list", { name: "Added roles" });
  if (!list) return [];
  const names: string[] = [];
  for (const button of list.querySelectorAll("button")) {
    names.push(button.getAttribute("aria-label")?.replace("Remove ", "") ?? "");
  }
  return names;
}

describe("TokenInput with suggestions", () => {
  it("is a collapsed combobox until something is typed", () => {
    render(<RoleInput />);

    expect(combobox().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("lists matching roles and an option to add the typed text", () => {
    render(<RoleInput />);

    type("front");

    expect(combobox().getAttribute("aria-expanded")).toBe("true");
    const options = screen
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toContain("Frontend Engineer");
    expect(options.at(-1)).toBe('Add "front"');
  });

  it("adds several roles in a row with the arrow keys and Enter", () => {
    render(<RoleInput />);

    type("backend");
    press("ArrowDown");
    expect(combobox().getAttribute("aria-activedescendant")).toBe(
      screen.getAllByRole("option")[0].id,
    );
    press("Enter");
    type("data eng");
    press("ArrowDown");
    press("Enter");

    expect(addedRoles()).toEqual(["Backend Engineer", "Data Engineer"]);
    expect(document.activeElement).toBe(combobox());
    expect((combobox() as HTMLInputElement).value).toBe("");
  });

  it("adds a role chosen with the pointer", () => {
    render(<RoleInput />);

    type("ux");
    fireEvent.click(screen.getByRole("option", { name: "UX Designer" }));

    expect(addedRoles()).toEqual(["UX Designer"]);
  });

  it("adds the person's own role as typed", () => {
    render(<RoleInput />);

    type("Developer Advocate");
    press("Enter");

    expect(addedRoles()).toEqual(["Developer Advocate"]);
  });

  it("adds the typed text from its own option", () => {
    render(<RoleInput />);

    type("Growth Engineer");
    fireEvent.click(
      screen.getByRole("option", { name: 'Add "Growth Engineer"' }),
    );

    expect(addedRoles()).toEqual(["Growth Engineer"]);
  });

  it("offers no add option when the text is already a suggestion", () => {
    render(<RoleInput />);

    type("qa engineer");

    expect(screen.queryByRole("option", { name: /^Add "/ })).toBeNull();
  });

  it("leaves chosen roles out of the suggestions", () => {
    render(<RoleInput initial={["Backend Engineer"]} />);

    type("backend");

    expect(
      screen.queryByRole("option", { name: "Backend Engineer" }),
    ).toBeNull();
  });

  it("closes on Escape and on Tab without adding anything", () => {
    render(<RoleInput />);

    type("data");
    press("ArrowDown");
    press("Escape");
    expect(screen.queryByRole("listbox")).toBeNull();

    type("data");
    press("Tab");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(addedRoles()).toEqual([]);
  });

  it("wraps from the last option to the first", () => {
    render(<RoleInput />);

    type("sre");
    press("ArrowUp");
    const options = screen.getAllByRole("option");
    expect(combobox().getAttribute("aria-activedescendant")).toBe(
      options.at(-1)?.id,
    );
    press("ArrowDown");
    expect(combobox().getAttribute("aria-activedescendant")).toBe(
      options[0].id,
    );
  });

  it("scrolls the highlighted option into view", () => {
    render(<RoleInput />);

    type("engineer");
    press("ArrowUp");

    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(
      screen.getAllByRole("option").at(-1),
    );
  });

  it("reopens the list with ArrowDown after Escape", () => {
    render(<RoleInput />);

    type("data");
    press("Escape");
    press("ArrowDown");

    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("announces how many suggestions there are", () => {
    render(<RoleInput />);

    type("sre");

    expect(screen.getByText("2 suggestions.")).toBeTruthy();
  });
});
