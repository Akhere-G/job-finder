import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProfileSetup from "@/components/profile/ProfileSetup";

const SAVED_PROFILE = {
  summary: null,
  targetRoles: ["Backend Engineer"],
  minimumPay: null,
  homeTownKey: null,
  homeTown: null,
  maxDistanceMiles: null,
  willingToRelocate: false,
  workModes: [],
  experiences: [],
  projects: [],
  extraSkills: [],
  version: 1,
  onboardedAt: null,
};

const SUGGESTION = {
  roles: [{ title: "Backend Engineer" }],
  skills: [],
  experiences: [
    {
      title: "Backend Engineer",
      company: "Monzo",
      startMonth: "2021-03",
      endMonth: null,
      current: true,
      description: "Payment APIs.",
      skills: ["Go"],
    },
  ],
  projects: [],
  truncated: false,
};

function sentBody(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  const [, init] = fetchMock.mock.calls[call];
  return JSON.parse(String(init?.body));
}

function stepList() {
  return screen.getByRole("list", { name: "Setup steps" });
}

function currentStep() {
  return within(stepList())
    .getAllByRole("listitem")
    .find((item) => item.getAttribute("aria-current") === "step");
}

function next(label: RegExp | string) {
  fireEvent.click(screen.getByRole("button", { name: label }));
}

describe("ProfileSetup", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("offers the CV and the form side by side in one card", () => {
    render(<ProfileSetup cvImportEnabled />);

    expect(
      screen.getByRole("heading", { name: "Upload your CV" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Fill it in yourself" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start the form" })).toBeTruthy();
  });

  it("offers only the form when CV import is off", () => {
    render(<ProfileSetup />);

    expect(
      screen.queryByRole("heading", { name: "Upload your CV" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Start the form" })).toBeTruthy();
  });

  it("walks through the four steps and back", () => {
    render(<ProfileSetup />);

    next("Start the form");
    expect(currentStep()?.textContent).toMatch(/What you're looking for/);
    expect(screen.getByLabelText("Target roles")).toBeTruthy();

    next("Next: experience");
    expect(currentStep()?.textContent).toMatch(/Experience/);
    expect(screen.getByRole("button", { name: "Add experience" })).toBeTruthy();

    next("Back");
    expect(currentStep()?.textContent).toMatch(/What you're looking for/);
  });

  it("fills the steps from a CV and asks the person to check what was found", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ data: { suggestion: SUGGESTION } }),
    );
    render(<ProfileSetup cvImportEnabled />);

    fireEvent.change(screen.getByLabelText("CV file"), {
      target: { files: [new File(["cv"], "cv.pdf")] },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /I agree/ }));
    next("Read my CV");

    expect(
      await screen.findByRole("button", { name: "Remove Backend Engineer" }),
    ).toBeTruthy();
    next("Next: experience");

    expect(screen.getByText(/Check what we found/)).toBeTruthy();
    expect(screen.getByText("From your CV")).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Backend Engineer · Monzo" }),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("offers the form when the CV can't be read", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "CV_UNREADABLE", message: "Unreadable." } },
        { status: 422 },
      ),
    );
    render(<ProfileSetup cvImportEnabled />);

    fireEvent.change(screen.getByLabelText("CV file"), {
      target: { files: [new File(["cv"], "cv.pdf")] },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /I agree/ }));
    next("Read my CV");
    fireEvent.click(
      await screen.findByRole("button", { name: "Fill it in myself" }),
    );

    expect(screen.getByLabelText("Target roles")).toBeTruthy();
  });

  it("saves a new profile from the last step and says today's jobs are on the way", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { data: { profile: SAVED_PROFILE }, meta: { requestId: "r" } },
        { status: 201 },
      ),
    );
    render(<ProfileSetup />);

    next("Start the form");
    fireEvent.change(screen.getByRole("combobox", { name: "Target roles" }), {
      target: { value: "Backend Engineer" },
    });
    next("Next: experience");
    next("Next: projects");
    next("Next: preferences");
    next("Save profile");

    expect(
      await screen.findByRole("heading", { name: "Your profile is saved" }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "See today's jobs" })
        .getAttribute("href"),
    ).toBe("/jobs");
    expect(sentBody(fetchMock, 0)).toMatchObject({
      targetRoles: ["Backend Engineer"],
      expectedVersion: 0,
      completeOnboarding: true,
    });
  });

  it("goes back to the step with a rejected field and links the error to it", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "INVALID_FIELD",
            message: "Invalid.",
            details: [
              { field: "targetRoles", message: "Add at least one role." },
            ],
          },
        },
        { status: 422 },
      ),
    );
    render(<ProfileSetup />);

    next("Start the form");
    next("Next: experience");
    next("Next: projects");
    next("Next: preferences");
    next("Save profile");

    await waitFor(() =>
      expect(currentStep()?.textContent).toMatch(/What you're looking for/),
    );
    const roles = screen.getByRole("combobox", { name: "Target roles" });
    expect(roles.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toMatch(
      /Add at least one role/,
    );
  });

  it("ends with optional company preferences that keep a sector out of both lists", () => {
    render(<ProfileSetup />);

    next("Start the form");
    next("Next: experience");
    next("Next: projects");
    next("Next: preferences");

    expect(currentStep()?.textContent).toMatch(/Preferences/);
    const liked = screen.getByRole("group", { name: "Sectors you'd like" });
    const avoided = screen.getByRole("group", { name: "Sectors to avoid" });
    fireEvent.click(within(liked).getByRole("checkbox", { name: "Fintech" }));

    expect(
      within(avoided).getByRole<HTMLInputElement>("checkbox", {
        name: "Fintech",
      }).disabled,
    ).toBe(true);
  });

  it("saves the chosen preferences with the profile", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { data: { profile: SAVED_PROFILE }, meta: { requestId: "r" } },
        { status: 201 },
      ),
    );
    render(<ProfileSetup />);

    next("Start the form");
    fireEvent.change(screen.getByRole("combobox", { name: "Target roles" }), {
      target: { value: "Backend Engineer" },
    });
    next("Next: experience");
    next("Next: projects");
    next("Next: preferences");
    fireEvent.click(
      within(screen.getByRole("group", { name: "Sectors to avoid" })).getByRole(
        "checkbox",
        { name: "Consultancy" },
      ),
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Learning and development" }),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: /Scale-up/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Permanent" }));
    fireEvent.click(
      screen.getByRole("checkbox", { name: /I need visa sponsorship/ }),
    );
    next("Save profile");

    await screen.findByRole("heading", { name: "Your profile is saved" });
    expect(sentBody(fetchMock, 0)).toMatchObject({
      desiredSectors: [],
      unwantedSectors: ["consultancy"],
      companyValues: ["learning"],
      companySizes: ["scaleup"],
      employmentTypes: ["permanent"],
      needsVisaSponsorship: true,
    });
  });

  it("skips the preferences and saves without them", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { data: { profile: SAVED_PROFILE }, meta: { requestId: "r" } },
        { status: 201 },
      ),
    );
    render(<ProfileSetup />);

    next("Start the form");
    fireEvent.change(screen.getByRole("combobox", { name: "Target roles" }), {
      target: { value: "Backend Engineer" },
    });
    next("Next: experience");
    next("Next: projects");
    next("Next: preferences");
    fireEvent.click(screen.getByRole("checkbox", { name: "Contract" }));
    next("Skip and save");

    await screen.findByRole("heading", { name: "Your profile is saved" });
    expect(sentBody(fetchMock, 0)).toMatchObject({
      targetRoles: ["Backend Engineer"],
      employmentTypes: [],
      desiredSectors: [],
    });
  });
});
