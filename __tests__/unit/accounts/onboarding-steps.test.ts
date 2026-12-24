import { describe, expect, it } from "vitest";
import {
  findInvalidStep,
  ONBOARDING_STEPS,
  validateOnboardingStep,
} from "@/lib/accounts/onboarding-steps";
import { defaultSearchValues } from "@/lib/search/search-query";

const valid = {
  ...defaultSearchValues,
  roles: [{ title: "Data Engineer", years: "" }],
};

describe("onboarding steps", () => {
  it("lists the four steps in order", () => {
    expect(ONBOARDING_STEPS.map((step) => step.label)).toEqual([
      "Role",
      "Location",
      "Salary",
      "Must-haves",
    ]);
  });

  it("asks for roles, with their years, on the first step", () => {
    expect(ONBOARDING_STEPS[0].fields).toEqual(["roles", "seniority"]);
  });
});

describe("validateOnboardingStep", () => {
  it("accepts complete criteria on every step", () => {
    for (const step of [1, 2, 3, 4] as const) {
      expect(validateOnboardingStep(step, valid)).toEqual({});
    }
  });

  it("reports the same role messages as the search form", () => {
    expect(validateOnboardingStep(1, defaultSearchValues)).toEqual({
      roles: "Enter at least one role.",
    });
    expect(
      validateOnboardingStep(1, {
        ...valid,
        roles: ["a", "b", "c", "d", "e", "f"].map((title) => ({
          title,
          years: "",
        })),
      }),
    ).toEqual({ roles: "Enter up to 5 roles." });
  });

  it("checks each role's years of experience on the role step", () => {
    const errors = validateOnboardingStep(1, {
      ...valid,
      roles: [
        { title: "Data Engineer", years: "" },
        { title: "Analyst", years: "51" },
      ],
    });

    expect(Object.values(errors)).toEqual([
      "Enter a whole number from 0 to 50.",
    ]);
  });

  it("keys a role title error by the row the user sees, counting blank rows", () => {
    expect(
      validateOnboardingStep(1, {
        ...valid,
        roles: [
          { title: "", years: "" },
          { title: "", years: "5" },
        ],
      }),
    ).toEqual({ "roles.1.title": "Enter a role." });
  });

  it("keys a role years error by the form's years field on the row the user sees", () => {
    expect(
      validateOnboardingStep(1, {
        ...valid,
        roles: [
          { title: "A", years: "" },
          { title: "", years: "" },
          { title: "B", years: "x" },
        ],
      }),
    ).toEqual({ "roles.2.years": "Enter a whole number from 0 to 50." });
  });

  it("checks location and work mode on the location step", () => {
    expect(
      validateOnboardingStep(2, {
        ...valid,
        location: "mars",
        workMode: "anywhere",
      }),
    ).toEqual({
      location: "Choose a UK location.",
      workMode: "Choose a work mode.",
    });
  });

  it("allows a blank salary but rejects a fractional one", () => {
    expect(validateOnboardingStep(3, { ...valid, minSalary: "" })).toEqual({});
    expect(validateOnboardingStep(3, { ...valid, minSalary: "12.5" })).toEqual({
      minSalary: "Enter a whole number greater than 0.",
    });
  });

  it("requires a salary period and currency once a salary is entered", () => {
    const errors = validateOnboardingStep(3, {
      ...valid,
      minSalary: "45000",
      salaryPeriod: "",
      salaryCurrency: "",
    });

    expect(Object.keys(errors).sort()).toEqual([
      "salaryCurrency",
      "salaryPeriod",
    ]);
  });

  it("limits skills on the must-haves step", () => {
    expect(
      validateOnboardingStep(4, {
        ...valid,
        skills: Array.from({ length: 16 }, (_, index) => `skill ${index}`),
      }),
    ).toEqual({ skills: "Enter up to 15 skills." });
    expect(
      validateOnboardingStep(4, { ...valid, skills: ["s".repeat(41)] }),
    ).toEqual({ skills: "Each skill must be 40 characters or fewer." });
  });

  it("ignores problems that belong to other steps", () => {
    const invalidElsewhere = {
      ...defaultSearchValues,
      location: "mars",
      minSalary: "12.5",
    };

    expect(
      validateOnboardingStep(1, {
        ...invalidElsewhere,
        roles: [{ title: "QA", years: "" }],
      }),
    ).toEqual({});
    expect(validateOnboardingStep(2, invalidElsewhere)).toEqual({
      location: "Choose a UK location.",
    });
    expect(validateOnboardingStep(3, invalidElsewhere)).toEqual({
      minSalary: "Enter a whole number greater than 0.",
    });
    expect(validateOnboardingStep(4, invalidElsewhere)).toEqual({});
  });
});

describe("findInvalidStep", () => {
  it("sends a draft with invalid role years back to the role step", () => {
    const found = findInvalidStep(4, {
      ...valid,
      location: "mars",
      roles: [{ title: "Data Engineer", years: "1.5" }],
    });

    expect(found?.step).toBe(1);
    expect(Object.values(found?.errors ?? {})).toEqual([
      "Enter a whole number from 0 to 50.",
    ]);
  });
});
