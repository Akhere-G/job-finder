import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProfileEditor from "@/components/profile/ProfileEditor";

const TODAY = new Date("2026-12-25T10:00:00.000Z");
const STORED_VERSION = 3;

const storedProfile = {
  summary: "Frontend engineer",
  targetRoles: ["Frontend Engineer"],
  minimumPay: { amount: 50000, currency: "GBP", period: "year" },
  homeTownKey: "reading",
  homeTown: { key: "reading", name: "Reading", county: "Berkshire" },
  maxDistanceMiles: 50,
  willingToRelocate: false,
  workModes: ["remote", "hybrid"],
  experiences: [
    {
      title: "Frontend Engineer",
      company: "Ocado Technology",
      description: "Checkout pages in React.",
      startMonth: "2023-03",
      endMonth: null,
      skills: ["React", "TypeScript"],
    },
  ],
  projects: [
    {
      name: "Budget tracker",
      description: "A Next.js app.",
      skills: ["Next.js"],
    },
  ],
  extraSkills: ["Figma"],
  experience: {
    totalMonths: 46,
    totalYears: 3,
    band: "mid",
    roleYears: [{ role: "Frontend Engineer", years: 3 }],
  },
  version: STORED_VERSION,
  onboardedAt: null,
};

function profileResponse(
  overrides: Record<string, unknown> = {},
  status = 200,
) {
  return Response.json(
    {
      data: { profile: { ...storedProfile, ...overrides }, searchRunIds: [] },
      meta: { requestId: "request-1" },
    },
    { status },
  );
}

function failed(status: number, code: string, details?: unknown) {
  return Response.json(
    {
      error: { code, message: "Something went wrong.", details },
      meta: { requestId: "request-2" },
    },
    { status },
  );
}

function sentBody(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  const [, init] = fetchMock.mock.calls[call];
  return JSON.parse(String(init?.body));
}

function describedText(element: HTMLElement): string {
  const ids = (element.getAttribute("aria-describedby") ?? "").split(/\s+/);
  return ids
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");
}

function experienceSection() {
  return screen.getByRole("region", { name: "Experience" });
}

describe("ProfileEditor", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(TODAY);
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows skeleton rows while the profile loads", () => {
    fetchMock.mockReturnValueOnce(new Promise<Response>(() => undefined));

    render(<ProfileEditor />);

    expect(screen.getByRole("status").textContent).toMatch(
      /Loading your profile/,
    );
    expect(screen.queryByRole("button", { name: "Save profile" })).toBeNull();
  });

  it("shows the years and level used for matching, worked out from the experience dates", async () => {
    fetchMock.mockResolvedValueOnce(profileResponse());

    render(<ProfileEditor />);

    expect(await screen.findByText(/About 3 years in total/)).toBeTruthy();
    expect(within(experienceSection()).getByText("mid-level")).toBeTruthy();
    expect(
      within(experienceSection()).getByRole("heading", {
        name: "Frontend Engineer · Ocado Technology",
      }),
    ).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Home town").value).toBe(
      "Reading, Berkshire",
    );
  });

  it("never changes the years or the level when a project is added", async () => {
    fetchMock.mockResolvedValueOnce(profileResponse());
    render(<ProfileEditor />);
    await screen.findByText(/About 3 years in total/);

    fireEvent.click(screen.getByRole("button", { name: "Add project" }));
    fireEvent.change(screen.getAllByLabelText("Project name")[0], {
      target: { value: "Ten-year side project" },
    });

    expect(screen.getByText(/About 3 years in total/)).toBeTruthy();
  });

  it("sends a person without a profile to the first-run setup", async () => {
    fetchMock.mockResolvedValueOnce(failed(404, "PROFILE_NOT_FOUND"));

    render(<ProfileEditor />);

    const link = await screen.findByRole("link", { name: "Set up my profile" });
    expect(link.getAttribute("href")).toBe("/profile/setup");
  });

  it("shows an error state with one way to try again", async () => {
    fetchMock
      .mockResolvedValueOnce(failed(503, "DATABASE_UNAVAILABLE"))
      .mockResolvedValueOnce(profileResponse());

    render(<ProfileEditor />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByText(/About 3 years in total/)).toBeTruthy();
  });

  it("saves the whole profile with the version it was loaded at", async () => {
    fetchMock
      .mockResolvedValueOnce(profileResponse())
      .mockResolvedValueOnce(profileResponse({ version: STORED_VERSION + 1 }));
    render(<ProfileEditor />);
    await screen.findByText(/About 3 years in total/);
    await waitFor(() =>
      expect(
        document.querySelectorAll("#home-town-options option").length,
      ).toBeGreaterThan(0),
    );

    fireEvent.change(screen.getByLabelText("Minimum pay"), {
      target: { value: "55,000" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "In office" }));
    fireEvent.click(
      screen.getByRole("checkbox", { name: "I'm willing to relocate" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    expect(await screen.findByText("Profile saved")).toBeTruthy();
    expect(sentBody(fetchMock, 1)).toEqual({
      summary: "Frontend engineer",
      targetRoles: ["Frontend Engineer"],
      minimumPay: { amount: 55000, period: "year" },
      homeTownKey: "reading",
      maxDistanceMiles: 50,
      willingToRelocate: true,
      workModes: ["remote", "hybrid", "in-office"],
      experiences: storedProfile.experiences,
      projects: storedProfile.projects,
      extraSkills: ["Figma"],
      desiredSectors: [],
      unwantedSectors: [],
      companyValues: [],
      companySizes: [],
      needsVisaSponsorship: false,
      employmentTypes: [],
      expectedVersion: STORED_VERSION,
    });
  });

  it("loads and saves the company preferences", async () => {
    fetchMock
      .mockResolvedValueOnce(
        profileResponse({
          desiredSectors: ["fintech"],
          companySizes: ["startup"],
        }),
      )
      .mockResolvedValueOnce(profileResponse());
    render(<ProfileEditor />);
    const liked = await screen.findByRole("group", {
      name: "Sectors you'd like",
    });

    expect(
      within(liked).getByRole<HTMLInputElement>("checkbox", {
        name: "Fintech",
      }).checked,
    ).toBe(true);
    fireEvent.click(within(liked).getByRole("checkbox", { name: "Fintech" }));
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    await screen.findByText("Profile saved");
    expect(sentBody(fetchMock, 1)).toMatchObject({
      desiredSectors: [],
      companySizes: ["startup"],
    });
  });

  it("links a rejected end month to its field and opens that role", async () => {
    const [current] = storedProfile.experiences;
    fetchMock
      .mockResolvedValueOnce(
        profileResponse({ experiences: [{ ...current, endMonth: "2025-01" }] }),
      )
      .mockResolvedValueOnce(
        failed(422, "INVALID_FIELD", [
          {
            field: "experiences.0.endMonth",
            message: "The end month must be after the start month.",
          },
        ]),
      );
    render(<ProfileEditor />);
    await screen.findByText(/About 1 year in total/);

    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    const summary = await screen.findByRole("alert");
    expect(summary.textContent).toMatch(/end month must be after/);
    const endMonth = within(experienceSection()).getByLabelText("End month");
    expect(endMonth.getAttribute("aria-invalid")).toBe("true");
    expect(describedText(endMonth)).toMatch(/end month must be after/);
  });

  it("offers a reload when the profile changed elsewhere", async () => {
    fetchMock
      .mockResolvedValueOnce(profileResponse())
      .mockResolvedValueOnce(failed(409, "PROFILE_VERSION_CONFLICT"))
      .mockResolvedValueOnce(profileResponse({ version: STORED_VERSION + 2 }));
    render(<ProfileEditor />);
    await screen.findByText(/About 3 years in total/);

    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reload" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
  });
  it("fills the form from a CV and saves nothing until Save profile is pressed", async () => {
    fetchMock.mockResolvedValueOnce(profileResponse()).mockResolvedValueOnce(
      Response.json({
        data: {
          suggestion: {
            roles: [{ title: "Backend Engineer" }],
            skills: ["Kubernetes"],
            experiences: [
              {
                title: "Backend Engineer",
                company: "Monzo",
                startMonth: "2019-01",
                endMonth: "2023-02",
                current: false,
                description: "Payment APIs.",
                skills: ["Go"],
              },
            ],
            projects: [],
            truncated: false,
          },
        },
      }),
    );
    render(<ProfileEditor cvImportEnabled />);
    await screen.findByText(/About 3 years in total/);

    fireEvent.click(screen.getByRole("button", { name: "Upload CV" }));
    fireEvent.change(screen.getByLabelText("CV file"), {
      target: { files: [new File(["cv"], "cv.pdf")] },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /I agree/ }));
    fireEvent.click(screen.getByRole("button", { name: "Read my CV" }));

    expect(
      await screen.findByRole("button", { name: "Remove Backend Engineer" }),
    ).toBeTruthy();
    expect(
      within(experienceSection()).getByRole("heading", {
        name: "Backend Engineer · Monzo",
      }),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("hides the CV row when CV import is off", async () => {
    fetchMock.mockResolvedValueOnce(profileResponse());
    render(<ProfileEditor />);
    await screen.findByText(/About 3 years in total/);

    expect(screen.queryByRole("button", { name: "Upload CV" })).toBeNull();
  });
});
