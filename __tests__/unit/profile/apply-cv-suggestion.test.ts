import { describe, expect, it } from "vitest";
import { applyCvSuggestion } from "@/components/profile/apply-cv-suggestion";
import {
  emptyExperience,
  toFormValues,
  type ProfileValues,
} from "@/components/profile/profile-form-values";
import type { CvSuggestion } from "@/lib/domain/normalise-cv-suggestion";

function suggestion(overrides: Partial<CvSuggestion> = {}): CvSuggestion {
  return {
    roles: [],
    skills: [],
    experiences: [],
    projects: [],
    ...overrides,
  };
}

function withValues(overrides: Partial<ProfileValues>): ProfileValues {
  return { ...toFormValues(null), ...overrides };
}

describe("applyCvSuggestion", () => {
  it("fills an empty form with the roles, dated experiences, projects and skills from the CV", () => {
    const next = applyCvSuggestion(
      toFormValues(null),
      suggestion({
        roles: [{ title: "Backend Engineer", yearsExperience: 4 }],
        skills: ["TypeScript", "Docker"],
        experiences: [
          {
            title: "Backend Engineer",
            company: "Monzo",
            startMonth: "2021-03",
            endMonth: null,
            current: true,
            description: "Payment APIs.",
            skills: ["TypeScript"],
          },
          {
            title: "Developer",
            company: null,
            startMonth: "2018-09",
            endMonth: "2021-02",
            current: false,
            description: "",
            skills: [],
          },
        ],
        projects: [
          { name: "Bus tracker", description: "Live buses.", skills: ["Go"] },
        ],
      }),
    );

    expect(next.targetRoles.tokens).toEqual(["Backend Engineer"]);
    expect(next.experiences).toEqual([
      {
        title: "Backend Engineer",
        company: "Monzo",
        description: "Payment APIs.",
        startMonth: "03",
        startYear: "2021",
        isCurrent: true,
        endMonth: "",
        endYear: "",
        skills: { tokens: ["TypeScript"], draft: "" },
      },
      {
        title: "Developer",
        company: "",
        description: "",
        startMonth: "09",
        startYear: "2018",
        isCurrent: false,
        endMonth: "02",
        endYear: "2021",
        skills: { tokens: [], draft: "" },
      },
    ]);
    expect(next.projects).toEqual([
      {
        name: "Bus tracker",
        description: "Live buses.",
        skills: { tokens: ["Go"], draft: "" },
      },
    ]);
    expect(next.extraSkills.tokens).toEqual(["Docker"]);
  });

  it("keeps what is already filled in and adds only what is new", () => {
    const current = withValues({
      targetRoles: { tokens: ["backend engineer"], draft: "" },
      experiences: [
        { ...emptyExperience(), title: "Developer", company: "Acme" },
      ],
      projects: [
        {
          name: "Bus tracker",
          description: "",
          skills: { tokens: [], draft: "" },
        },
      ],
      extraSkills: { tokens: ["docker"], draft: "" },
      minimumPay: "50,000",
    });

    const next = applyCvSuggestion(
      current,
      suggestion({
        roles: [{ title: "Backend Engineer" }, { title: "Platform Engineer" }],
        skills: ["Docker", "Kubernetes", "Go"],
        experiences: [
          {
            title: "developer",
            company: "ACME",
            startMonth: null,
            endMonth: null,
            current: false,
            description: "",
            skills: ["Go"],
          },
        ],
        projects: [{ name: "bus tracker", description: "", skills: [] }],
      }),
    );

    expect(next.minimumPay).toBe("50,000");
    expect(next.targetRoles.tokens).toEqual([
      "backend engineer",
      "Platform Engineer",
    ]);
    expect(next.experiences).toHaveLength(1);
    expect(next.experiences[0]?.title).toBe("Developer");
    expect(next.projects).toHaveLength(1);
    expect(next.extraSkills.tokens).toEqual(["docker", "Kubernetes", "Go"]);
  });

  it("never goes past the Profile limits", () => {
    const roles = [];
    for (let index = 0; index < 8; index += 1) {
      roles.push({ title: `Role ${index}` });
    }

    const next = applyCvSuggestion(toFormValues(null), suggestion({ roles }));

    expect(next.targetRoles.tokens).toHaveLength(5);
  });
});
