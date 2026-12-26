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
    change("Work mode", "hybrid");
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
    expect(screen.getByDisplayValue("Hybrid")).toBeTruthy();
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

  it("preserves entered values when the role and salary limits fail", async () => {
    render(<SearchForm />);
    const longRole = "a".repeat(61);
    change(ROLES, longRole);
    change("Minimum salary (optional)", "12.5");
    submit();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("60 characters"),
    );
    expect(screen.getByRole("alert").textContent).toContain("whole number");
    for (const value of [longRole, "12.5"]) {
      expect(screen.getByDisplayValue(value)).toBeTruthy();
    }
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

  it("shows salary options when needed and drops them when salary is cleared", async () => {
    render(<SearchForm />);
    expect(screen.queryByLabelText("Salary period")).toBeNull();
    expect(screen.queryByLabelText("Currency")).toBeNull();

    change("Minimum salary (optional)", "45000");
    expect(screen.getByDisplayValue("Per year")).toBeTruthy();
    expect(screen.getByDisplayValue("GBP (£)")).toBeTruthy();
    change("Currency", "EUR");
    change("Minimum salary (optional)", "");

    expect(screen.queryByLabelText("Salary period")).toBeNull();
    expect(screen.queryByLabelText("Currency")).toBeNull();
    addRole("Data Engineer");
    submit();

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/search?roles=Data+Engineer&location=uk&workMode=unspecified",
      ),
    );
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

    const skills = screen.getByRole("textbox", { name: "Skills (optional)" });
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
    change("Minimum salary (optional)", "45000");

    press("Reset");

    const added = screen.getByRole("list", { name: "Added roles" });
    expect(added.textContent).toContain("Data Engineer");
    expect(added.textContent).not.toContain("Platform Engineer");
    expect(screen.getByDisplayValue("Bristol")).toBeTruthy();
    expect(screen.queryByLabelText("Salary period")).toBeNull();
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
