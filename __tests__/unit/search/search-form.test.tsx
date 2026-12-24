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

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Show jobs" }));
}

beforeEach(() => push.mockClear());
afterEach(cleanup);

describe("SearchForm", () => {
  it("announces a missing role, describes the field error and keeps other entries", async () => {
    render(<SearchForm />);
    change("Location", "bristol");
    change("Work mode", "hybrid");
    change("Years of experience (optional)", "3");
    submit();

    const role = screen.getByRole("textbox", { name: "Roles" });
    await waitFor(() => expect(role.getAttribute("aria-invalid")).toBe("true"));
    expect(role.getAttribute("aria-describedby")).toContain("roles-error");
    expect(document.getElementById("roles-error")?.textContent).toBe(
      "Enter at least one role.",
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Enter at least one role.",
    );
    expect(screen.getByDisplayValue("Bristol")).toBeTruthy();
    expect(screen.getByDisplayValue("Hybrid")).toBeTruthy();
    expect(screen.getByDisplayValue("3")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("summarises the fields to fix, links to each and moves focus to the summary", async () => {
    render(<SearchForm />);
    change("Years of experience (optional)", "eighty");
    submit();

    const summary = await screen.findByRole("alert");
    await waitFor(() => expect(document.activeElement).toBe(summary));
    expect(summary.textContent).toContain("Fix 2 fields to see jobs:");
    expect(
      screen
        .getByRole("link", { name: /^Roles — Enter at least one role\./ })
        .getAttribute("href"),
    ).toBe("#roles");
  });

  it("preserves entered values when shared role, experience and salary limits fail", async () => {
    render(<SearchForm />);
    const longRole = "a".repeat(61);
    change("Roles", longRole);
    change("Years of experience (optional)", "51");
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
    change("Roles", "Data Engineer");
    submit();

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/jobs?roles=Data+Engineer&location=uk&workMode=unspecified",
      ),
    );
  });

  it("validates skill limits and submits trimmed, lowercased, deduplicated skills", async () => {
    render(<SearchForm />);
    change("Roles", "DevOps Engineer");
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
        "/jobs?roles=DevOps+Engineer&location=uk&workMode=unspecified&skills=typescript",
      ),
    );
  });

  it("searches any level by default and only the chosen level once one is picked", async () => {
    render(<SearchForm />);
    change("Roles", "DevOps Engineer");

    expect(screen.getByDisplayValue("Any level")).toBeTruthy();
    submit();
    await waitFor(() =>
      expect(push).toHaveBeenLastCalledWith(
        "/jobs?roles=DevOps+Engineer&location=uk&workMode=unspecified",
      ),
    );

    change("Level (optional)", "senior");
    submit();
    await waitFor(() =>
      expect(push).toHaveBeenLastCalledWith(
        "/jobs?roles=DevOps+Engineer&location=uk&workMode=unspecified&seniority=senior",
      ),
    );
  });

  it("restores the initial criteria and clears token drafts on reset", () => {
    render(
      <SearchForm
        initialValues={{
          ...defaultSearchValues,
          roles: ["Data Engineer"],
          location: "bristol",
        }}
      />,
    );
    change("Roles", "Backend Engineer");
    fireEvent.click(screen.getByRole("button", { name: "Add role" }));
    change("Roles", "Platform Engineer");
    change("Location", "london");
    change("Minimum salary (optional)", "45000");

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    expect(
      screen.getByRole("button", { name: "Remove Data Engineer" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Remove Backend Engineer" }),
    ).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>("Roles").value).toBe("");
    expect(screen.getByDisplayValue("Bristol")).toBeTruthy();
    expect(screen.queryByLabelText("Salary period")).toBeNull();
  });
});
