import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OnboardingSteps from "@/components/onboarding/OnboardingSteps";
import { ONBOARDING_DRAFT_KEY } from "@/lib/accounts/onboarding-draft";
import { defaultSearchValues } from "@/lib/search/search-query";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function addToken(label: string, value: string) {
  change(label, value);
  fireEvent.keyDown(screen.getByRole("textbox", { name: label }), {
    key: "Enter",
  });
}

async function expectStep(progress: string) {
  expect(await screen.findByText(progress)).toBeTruthy();
}

function storedDraft() {
  return JSON.parse(localStorage.getItem(ONBOARDING_DRAFT_KEY) ?? "null");
}

async function completeRoleStep() {
  change("Role 1", "Data Engineer");
  press("Continue");
  await expectStep("Step 2 of 4: Location");
}

async function reachLastStep() {
  await completeRoleStep();
  press("Continue");
  await expectStep("Step 3 of 4: Salary");
  press("Continue");
  await expectStep("Step 4 of 4: Must-haves");
}

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("OnboardingSteps", () => {
  it("shows progress as text, marks the current step and moves focus to the new step heading", async () => {
    render(<OnboardingSteps />);

    expect(screen.getByText("Step 1 of 4: Role")).toBeTruthy();
    const current = document.querySelectorAll('[aria-current="step"]');
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toContain("Role");

    await completeRoleStep();

    const updated = document.querySelectorAll('[aria-current="step"]');
    expect(updated).toHaveLength(1);
    expect(updated[0].textContent).toContain("Location");
    expect(document.activeElement?.tagName).toMatch(/^H[1-6]$/);
  });

  it("names completed steps as done in the progress list", async () => {
    render(<OnboardingSteps />);
    const progress = screen.getByRole("list", { name: "Progress" });
    expect(progress.textContent).toContain("Role (current step)");

    await completeRoleStep();

    expect(progress.textContent).toContain("Role (done)");
    expect(progress.textContent).toContain("Location (current step)");
  });

  it("announces a missing role, links the error to the field and stays on the step without saving", async () => {
    render(<OnboardingSteps />);
    press("Continue");

    const roles = screen.getByRole("group", { name: "Roles" });
    await waitFor(() =>
      expect(roles.getAttribute("aria-describedby")).toContain("roles-error"),
    );
    expect(document.activeElement).toBe(screen.getByLabelText("Role 1"));
    expect(screen.getByRole("alert").textContent).toContain(
      "Enter at least one role.",
    );
    expect(screen.getByText("Step 1 of 4: Role")).toBeTruthy();
    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it("links an error in a role row to that row and focuses it", async () => {
    render(<OnboardingSteps />);
    change("Role 1", "Platform Engineer");
    press("Add another role");
    change("Years of experience for role 2", "3");
    press("Continue");

    const title = screen.getByLabelText("Role 2");
    await waitFor(() =>
      expect(title.getAttribute("aria-invalid")).toBe("true"),
    );
    expect(document.getElementById("roles-1-title-error")?.textContent).toBe(
      "Enter a role.",
    );
    expect(document.activeElement).toBe(title);
    expect(screen.getByRole("alert").textContent).toContain("Enter a role.");
    expect(screen.getByText("Step 1 of 4: Role")).toBeTruthy();
  });

  it("keeps the entered values when going back and forward", async () => {
    render(<OnboardingSteps />);
    change("Role 1", "Data Engineer");
    change("Years of experience for role 1", "4");
    press("Add another role");
    change("Role 2", "Analytics Engineer");
    press("Continue");
    await expectStep("Step 2 of 4: Location");
    change("Location", "bristol");
    change("Work mode", "hybrid");

    press("Back");
    await expectStep("Step 1 of 4: Role");
    expect(screen.getByLabelText<HTMLInputElement>("Role 1").value).toBe(
      "Data Engineer",
    );
    expect(
      screen.getByLabelText<HTMLInputElement>("Years of experience for role 1")
        .value,
    ).toBe("4");
    expect(screen.getByLabelText<HTMLInputElement>("Role 2").value).toBe(
      "Analytics Engineer",
    );

    press("Continue");
    await expectStep("Step 2 of 4: Location");
    expect(screen.getByDisplayValue("Bristol")).toBeTruthy();
    expect(screen.getByDisplayValue("Hybrid")).toBeTruthy();
  });

  it("shows the salary period and currency only when a salary is entered and announces an invalid salary", async () => {
    render(<OnboardingSteps />);
    await completeRoleStep();
    press("Continue");
    await expectStep("Step 3 of 4: Salary");
    expect(screen.queryByLabelText("Salary period")).toBeNull();
    expect(screen.queryByLabelText("Currency")).toBeNull();

    change("Minimum salary (optional)", "12.5");
    expect(screen.getByDisplayValue("Per year")).toBeTruthy();
    expect(screen.getByDisplayValue("GBP (£)")).toBeTruthy();
    press("Continue");

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Enter a whole number greater than 0.",
      ),
    );
    expect(screen.getByText("Step 3 of 4: Salary")).toBeTruthy();
    expect(screen.getByDisplayValue("12.5")).toBeTruthy();

    change("Minimum salary (optional)", "");
    expect(screen.queryByLabelText("Salary period")).toBeNull();
    press("Continue");
    await expectStep("Step 4 of 4: Must-haves");
  });

  it("lets the user skip the optional steps and see jobs from the required answers only", async () => {
    render(<OnboardingSteps />);
    await reachLastStep();

    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    press("See jobs");

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/search?roles=Data+Engineer&location=uk&workMode=unspecified",
      ),
    );
  });

  it("validates must-haves before showing jobs", async () => {
    render(<OnboardingSteps />);
    await reachLastStep();
    change("Skills (optional)", "s".repeat(41));
    press("See jobs");

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("40 characters"),
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("builds the jobs link from every answer given", async () => {
    render(<OnboardingSteps />);
    change("Role 1", "Data Engineer");
    change("Level (optional)", "mid");
    press("Continue");
    await expectStep("Step 2 of 4: Location");
    change("Location", "london");
    change("Work mode", "remote");
    press("Continue");
    await expectStep("Step 3 of 4: Salary");
    change("Minimum salary (optional)", "65000");
    change("Salary period", "year");
    change("Currency", "GBP");
    press("Continue");
    await expectStep("Step 4 of 4: Must-haves");
    addToken("Skills (optional)", "TypeScript");
    press("See jobs");

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/search?roles=Data+Engineer&location=london&workMode=remote&seniority=mid&minSalary=65000&salaryPeriod=year&salaryCurrency=GBP&skills=typescript",
      ),
    );
  });

  it("saves the draft before sending the person to sign up", async () => {
    render(<OnboardingSteps />);
    await reachLastStep();
    addToken("Skills (optional)", "TypeScript");
    press("Create an account to keep this");

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/sign-up?next=/onboarding/complete"),
    );
    expect(storedDraft()).toEqual({
      version: 2,
      step: 4,
      values: {
        ...defaultSearchValues,
        roles: [{ title: "Data Engineer", years: "" }],
        skills: ["typescript"],
      },
    });
  });

  it("saves only criteria after each completed step and resumes at the saved step after a remount", async () => {
    const { unmount } = render(<OnboardingSteps />);
    change("Role 1", "Data Engineer");
    change("Years of experience for role 1", "3");
    press("Continue");
    await expectStep("Step 2 of 4: Location");
    expect(storedDraft()).toEqual({
      version: 2,
      step: 2,
      values: {
        ...defaultSearchValues,
        roles: [{ title: "Data Engineer", years: "3" }],
      },
    });
    change("Location", "bristol");
    press("Continue");
    await expectStep("Step 3 of 4: Salary");
    expect(Object.keys(storedDraft()).sort()).toEqual([
      "step",
      "values",
      "version",
    ]);
    expect(Object.keys(storedDraft().values).sort()).toEqual(
      Object.keys(defaultSearchValues).sort(),
    );
    unmount();

    render(<OnboardingSteps />);

    await expectStep("Step 3 of 4: Salary");
    press("Back");
    await expectStep("Step 2 of 4: Location");
    expect(screen.getByDisplayValue("Bristol")).toBeTruthy();
    press("Back");
    await expectStep("Step 1 of 4: Role");
    expect(screen.getByLabelText<HTMLInputElement>("Role 1").value).toBe(
      "Data Engineer",
    );
    expect(screen.getByDisplayValue("3")).toBeTruthy();
  });

  it("starts again at the first step when the stored draft holds anything but criteria", async () => {
    localStorage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({
        version: 2,
        step: 3,
        values: {
          ...defaultSearchValues,
          roles: [{ title: "Data Engineer", years: "" }],
          email: "ada@example.com",
        },
      }),
    );

    render(<OnboardingSteps />);

    await expectStep("Step 1 of 4: Role");
    expect(screen.getByLabelText<HTMLInputElement>("Role 1").value).toBe("");
    expect(screen.queryByText(/ada@example.com/)).toBeNull();
  });

  it("works when storage is blocked and says progress will not be kept", async () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage blocked", "SecurityError");
    });
    render(<OnboardingSteps />);

    await expectStep("Step 1 of 4: Role");
    const notice = screen
      .getAllByRole("status")
      .find((status) => /will not be kept/i.test(status.textContent ?? ""));
    expect(notice).toBeTruthy();

    await completeRoleStep();
    press("Continue");
    await expectStep("Step 3 of 4: Salary");
    press("Continue");
    await expectStep("Step 4 of 4: Must-haves");
    press("See jobs");
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("keeps going and says progress will not be kept when a save is refused", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });
    render(<OnboardingSteps />);

    await completeRoleStep();

    expect(
      screen
        .getAllByRole("status")
        .some((status) => /will not be kept/i.test(status.textContent ?? "")),
    ).toBe(true);
  });
});
