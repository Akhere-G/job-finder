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

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function announcements() {
  return screen.getAllByRole("status").map((status) => status.textContent);
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

beforeEach(() => push.mockClear());
afterEach(cleanup);

describe("SearchForm", () => {
  it("announces a missing role, describes the field error and keeps other entries", async () => {
    render(<SearchForm />);
    change("Location", "bristol");
    change("Work mode", "hybrid");
    submit();

    const roles = screen.getByRole("group", { name: "Roles" });
    await waitFor(() =>
      expect(roles.getAttribute("aria-describedby")).toContain("roles-error"),
    );
    expect(document.getElementById("roles-error")?.textContent).toBe(
      "Enter at least one role.",
    );
    expect(
      screen
        .getByRole("link", { name: /^Roles — Enter at least one role\./ })
        .getAttribute("href"),
    ).toBe("#roles-0-title");
    expect(screen.getByDisplayValue("Bristol")).toBeTruthy();
    expect(screen.getByDisplayValue("Hybrid")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("summarises the fields to fix, links to each and moves focus to the summary", async () => {
    render(<SearchForm />);
    change("Years of experience for role 1", "eighty");
    submit();

    const summary = await screen.findByRole("alert");
    await waitFor(() => expect(document.activeElement).toBe(summary));
    expect(summary.textContent).toContain("Fix 2 fields to see jobs:");
    expect(
      screen
        .getByRole("link", { name: /^Role 1 — Enter a role\./ })
        .getAttribute("href"),
    ).toBe("#roles-0-title");
    expect(
      screen
        .getByRole("link", {
          name: /^Years of experience for role 1 — Enter a whole number/,
        })
        .getAttribute("href"),
    ).toBe("#roles-0-years");
  });

  it("preserves entered values when shared role, experience and salary limits fail", async () => {
    render(<SearchForm />);
    const longRole = "a".repeat(61);
    change("Role 1", longRole);
    change("Years of experience for role 1", "51");
    change("Minimum salary (optional)", "12.5");
    submit();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("60 characters"),
    );
    expect(screen.getByRole("alert").textContent).toContain("0 to 50");
    expect(screen.getByRole("alert").textContent).toContain("whole number");
    for (const value of [longRole, "51", "12.5"]) {
      expect(screen.getByDisplayValue(value)).toBeTruthy();
    }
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
    change("Role 1", "Data Engineer");
    submit();

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/search?roles=Data+Engineer&location=uk&workMode=unspecified",
      ),
    );
  });

  it("validates skill limits and submits trimmed, lowercased, deduplicated skills", async () => {
    render(<SearchForm />);
    change("Role 1", "DevOps Engineer");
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

  it("searches any level by default and only the chosen level once one is picked", async () => {
    render(<SearchForm />);
    change("Role 1", "DevOps Engineer");

    expect(screen.getByDisplayValue("Any level")).toBeTruthy();
    submit();
    await waitFor(() =>
      expect(push).toHaveBeenLastCalledWith(
        "/search?roles=DevOps+Engineer&location=uk&workMode=unspecified",
      ),
    );

    change("Level (optional)", "senior");
    submit();
    await waitFor(() =>
      expect(push).toHaveBeenLastCalledWith(
        "/search?roles=DevOps+Engineer&location=uk&workMode=unspecified&seniority=senior",
      ),
    );
  });

  it("restores the initial role rows and other criteria on reset", () => {
    render(
      <SearchForm
        initialValues={{
          ...defaultSearchValues,
          roles: [{ title: "Data Engineer", years: "4" }],
          location: "bristol",
        }}
      />,
    );
    change("Role 1", "Backend Engineer");
    press("Add another role");
    change("Role 2", "Platform Engineer");
    change("Location", "london");
    change("Minimum salary (optional)", "45000");

    press("Reset");

    expect(screen.getByLabelText<HTMLInputElement>("Role 1").value).toBe(
      "Data Engineer",
    );
    expect(
      screen.getByLabelText<HTMLInputElement>("Years of experience for role 1")
        .value,
    ).toBe("4");
    expect(screen.queryByLabelText("Role 2")).toBeNull();
    expect(screen.getByDisplayValue("Bristol")).toBeTruthy();
    expect(screen.queryByLabelText("Salary period")).toBeNull();
  });

  it("adds role rows up to five, moving focus to each new role and announcing it", () => {
    render(<SearchForm />);
    expect(screen.queryByRole("button", { name: "Remove role 1" })).toBeNull();

    for (let row = 2; row <= 5; row++) {
      press("Add another role");
      expect(document.activeElement).toBe(screen.getByLabelText(`Role ${row}`));
      expect(announcements()).toContain(`Role ${row} added.`);
    }

    const add = screen.getByRole("button", { name: "Add another role" });
    expect(add.hasAttribute("disabled")).toBe(true);
    expect(add.getAttribute("aria-describedby")).toBeTruthy();
    expect(
      document.getElementById(add.getAttribute("aria-describedby") ?? "")
        ?.textContent,
    ).toBe("You can add up to five roles.");
  });

  it("removes a role row, moving focus to the row before and announcing it", async () => {
    render(<SearchForm />);
    press("Add another role");
    press("Add another role");
    change("Role 3", "Data Engineer");

    press("Remove role 3");

    expect(screen.queryByLabelText("Role 3")).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("Role 2")),
    );
    expect(announcements()).toContain("Role 3 removed. 2 roles left.");
  });

  it("announces each removal even when the same row is removed twice", () => {
    render(<SearchForm />);
    press("Add another role");
    press("Add another role");

    press("Remove role 2");
    const first = announcements();
    press("Remove role 2");

    expect(announcements()).not.toEqual(first);
    expect(announcements().join(" ")).toContain("Role 2 removed.");
  });

  it("searches each role with its own years", async () => {
    render(<SearchForm />);
    change("Role 1", "Backend Engineer");
    change("Years of experience for role 1", "5");
    press("Add another role");
    change("Role 2", "Data Engineer");
    submit();

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/search?roles=Backend+Engineer&roleYears=5&roles=Data+Engineer&roleYears=&location=uk&workMode=unspecified",
      ),
    );
  });

  it("links an error in a later row to that row's field and ignores blank rows", async () => {
    render(<SearchForm />);
    change("Role 1", "Backend Engineer");
    press("Add another role");
    press("Add another role");
    change("Role 3", "Data Engineer");
    change("Years of experience for role 3", "x");
    submit();

    const years = screen.getByLabelText("Years of experience for role 3");
    await waitFor(() =>
      expect(years.getAttribute("aria-invalid")).toBe("true"),
    );
    expect(document.getElementById("roles-2-years-error")?.textContent).toBe(
      "Enter a whole number from 0 to 50.",
    );
    expect(years.getAttribute("aria-describedby")).toContain(
      "roles-2-years-error",
    );
    expect(
      screen
        .getByLabelText("Years of experience for role 2")
        .getAttribute("aria-invalid"),
    ).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });
});
