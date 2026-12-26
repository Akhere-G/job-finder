import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SearchForm from "@/app/search/SearchForm";
import { defaultSearchValues } from "@/lib/search/search-query";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const ROLES = "Roles you're looking for";

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function choose(name: string) {
  fireEvent.click(screen.getByRole("radio", { name }));
}

function isChosen(name: string) {
  return (screen.getByRole("radio", { name }) as HTMLInputElement).checked;
}

function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

function addRole(text: string) {
  change(ROLES, text);
  fireEvent.keyDown(screen.getByLabelText(ROLES), { key: "Enter" });
}

beforeEach(() => {
  push.mockClear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("SearchForm", () => {
  it("announces a missing role, links the summary to the field and keeps other entries", async () => {
    render(<SearchForm />);
    change("Location", "bristol");
    choose("Hybrid");
    submit();

    const roles = screen.getByRole("combobox", { name: ROLES });
    await waitFor(() =>
      expect(roles.getAttribute("aria-describedby")).toContain("roles-error"),
    );
    expect(document.getElementById("roles-error")?.textContent).toBe(
      "Enter at least one role.",
    );
    const summary = await screen.findByRole("alert");
    await waitFor(() => expect(document.activeElement).toBe(summary));
    expect(
      screen
        .getByRole("link", { name: /^Roles — Enter at least one role\./ })
        .getAttribute("href"),
    ).toBe("#roles");
    expect(screen.getByDisplayValue("Bristol")).toBeTruthy();
    expect(isChosen("Hybrid")).toBe(true);
    expect(push).not.toHaveBeenCalled();
  });

  it("has no years or level fields", () => {
    render(<SearchForm />);

    expect(screen.queryByLabelText(/Years of experience/)).toBeNull();
    expect(screen.queryByLabelText("Level (optional)")).toBeNull();
  });

  it("searches several chosen roles, including the one still being typed", async () => {
    render(<SearchForm />);
    change(ROLES, "backend");
    fireEvent.keyDown(screen.getByLabelText(ROLES), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByLabelText(ROLES), { key: "Enter" });
    addRole("Developer Advocate");
    change(ROLES, "Data Engineer");
    submit();

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/search?roles=Backend+Engineer&roles=Developer+Advocate&roles=Data+Engineer&location=uk&workMode=unspecified",
      ),
    );
  });

  it("preserves the entered role when the role length limit fails", async () => {
    render(<SearchForm />);
    const longRole = "a".repeat(61);
    change(ROLES, longRole);
    submit();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("60 characters"),
    );
    expect(screen.getByDisplayValue(longRole)).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("reports more than five roles against the roles field", async () => {
    render(<SearchForm />);
    for (const role of ["A", "B", "C", "D", "E", "F"])
      addRole(`${role} Engineer`);
    submit();

    await waitFor(() =>
      expect(document.getElementById("roles-error")?.textContent).toBe(
        "Enter up to 5 roles.",
      ),
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("offers work modes and salary floors as single-choice buttons", () => {
    render(<SearchForm />);

    expect(isChosen("Any work mode")).toBe(true);
    expect(isChosen("Any salary")).toBe(true);
    for (const name of ["Remote", "Hybrid", "In office", "£30k+", "£100k+"]) {
      expect(screen.getByRole("radio", { name })).toBeTruthy();
    }
    expect(screen.queryByLabelText("Salary period")).toBeNull();
    expect(screen.queryByLabelText("Currency")).toBeNull();
  });

  it("searches a salary floor as a yearly amount in pounds", async () => {
    render(<SearchForm />);
    addRole("Data Engineer");
    choose("Remote");
    choose("£50k+");
    submit();

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/search?roles=Data+Engineer&location=uk&workMode=remote&minSalary=50000&salaryPeriod=year&salaryCurrency=GBP",
      ),
    );
  });

  it("keeps a salary from a link that matches no floor as its own choice", async () => {
    render(
      <SearchForm
        initialValues={{
          ...defaultSearchValues,
          roles: ["Data Engineer"],
          minSalary: "450",
          salaryPeriod: "day",
        }}
      />,
    );

    expect(isChosen("£450+ a day")).toBe(true);
    submit();

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/search?roles=Data+Engineer&location=uk&workMode=unspecified&minSalary=450&salaryPeriod=day&salaryCurrency=GBP",
      ),
    );
  });

  it("suggests common skills as the person types", () => {
    render(<SearchForm />);
    change("Skills (optional)", "type");

    expect(screen.getByRole("option", { name: "TypeScript" })).toBeTruthy();
  });

  it("validates skill limits and submits trimmed, lowercased, deduplicated skills", async () => {
    render(<SearchForm />);
    addRole("DevOps Engineer");
    change("Skills (optional)", "s".repeat(41));
    submit();
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("40 characters"),
    );
    expect(push).not.toHaveBeenCalled();

    const skills = screen.getByRole("combobox", { name: "Skills (optional)" });
    change("Skills (optional)", "  TypeScript  ");
    fireEvent.keyDown(skills, { key: "Enter" });
    change("Skills (optional)", "typescript");
    submit();

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/search?roles=DevOps+Engineer&location=uk&workMode=unspecified&skills=typescript",
      ),
    );
  });

  it("restores the initial roles and other criteria on reset", () => {
    render(
      <SearchForm
        initialValues={{
          ...defaultSearchValues,
          roles: ["Data Engineer"],
          location: "bristol",
        }}
      />,
    );
    addRole("Platform Engineer");
    change("Location", "london");
    choose("£50k+");

    press("Reset");

    const added = screen.getByRole("list", { name: "Added roles" });
    expect(added.textContent).toContain("Data Engineer");
    expect(added.textContent).not.toContain("Platform Engineer");
    expect(screen.getByDisplayValue("Bristol")).toBeTruthy();
    expect(isChosen("Any salary")).toBe(true);
  });

  it("shows the experience the search will match on, with a link to edit it", () => {
    render(
      <SearchForm experienceNote="Matching on your experience: Backend Engineer, 6 years." />,
    );

    expect(
      screen.getByText(
        /Matching on your experience: Backend Engineer, 6 years\./,
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Edit profile" }).getAttribute("href"),
    ).toBe("/profile");
  });
});
