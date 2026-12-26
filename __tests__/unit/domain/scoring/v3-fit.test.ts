import { describe, expect, it } from "vitest";
import type { Job } from "@/db/job-schema";
import type {
  JobInsightsForScoring,
  ScoringProfile,
} from "@/lib/domain/scoring/rules-v3";
import { explainFitV3 } from "@/lib/domain/scoring/v3-fit";
import { jobFixture } from "../../search/search-test-fixtures";

const NOW = new Date("2026-12-25T09:00:00Z");

function profile(overrides: Partial<ScoringProfile> = {}): ScoringProfile {
  return {
    targetRoles: ["Frontend Engineer"],
    minimumPay: 50000,
    payCurrency: "GBP",
    payPeriod: "year",
    homeTownKey: "reading",
    maxDistanceMiles: 50,
    willingToRelocate: true,
    workModes: ["remote", "hybrid"],
    experiences: [
      {
        title: "Frontend Engineer",
        startMonth: "2023-01-01",
        endMonth: null,
        isCurrent: true,
        skills: ["React", "TypeScript"],
      },
    ],
    projects: [{ skills: ["Next.js"] }],
    extraSkills: [],
    ...overrides,
  };
}

function job(overrides: Partial<Job> = {}): Job {
  return jobFixture({
    title: "Frontend Engineer",
    seniority: "mid",
    locationText: "London, UK",
    jobLocationKeys: ["london"],
    workMode: "hybrid",
    salaryMin: 55000,
    salaryMax: 65000,
    salaryCurrency: "GBP",
    salaryPeriod: "year",
    ...overrides,
  });
}

const INSIGHTS: JobInsightsForScoring = {
  requiredSkills: ["React", "TypeScript", "Storybook"],
  niceToHaveSkills: ["Next.js", "GraphQL"],
  minYearsRequired: null,
  seniorityHint: null,
};

function verdicts(result: ReturnType<typeof explainFitV3>) {
  const rows: Record<string, string> = {};
  for (const row of result.rows) rows[row.criterion] = row.verdict;
  return rows;
}

describe("explainFitV3", () => {
  it("explains level, role, pay, distance and both skill lists", () => {
    const result = explainFitV3(profile(), job(), INSIGHTS, NOW);

    expect(verdicts(result)).toEqual({
      level: "matches",
      role: "matches",
      pay: "matches",
      distance: "matches",
      required_skills: "partial",
      nice_to_have: "partial",
    });
    expect(result.required).toEqual({
      have: ["React", "TypeScript"],
      fromProject: [],
      missing: ["Storybook"],
    });
    expect(result.niceToHave).toEqual({
      have: [],
      fromProject: ["Next.js"],
      missing: ["GraphQL"],
    });
    const skills = result.rows.find(
      (row) => row.criterion === "required_skills",
    );
    expect(skills?.detail).toBe(
      "You have 2 of 3: React, TypeScript. Missing: Storybook.",
    );
  });

  it("flags a role above your level, a pay shortfall and a far office", () => {
    const result = explainFitV3(
      profile(),
      job({
        title: "Lead Frontend Engineer",
        seniority: "lead",
        salaryMin: 30000,
        salaryMax: 35000,
        locationText: "Edinburgh",
        jobLocationKeys: ["edinburgh"],
      }),
      INSIGHTS,
      NOW,
    );

    expect(verdicts(result)).toMatchObject({
      level: "doesnt_match",
      pay: "doesnt_match",
      distance: "doesnt_match",
    });
  });

  it("says what is not stated when the listing or Profile lacks it", () => {
    const result = explainFitV3(
      profile({ homeTownKey: null, maxDistanceMiles: null, targetRoles: [] }),
      job({
        title: "Engineer",
        seniority: "unknown",
        salaryMin: null,
        salaryMax: null,
        workMode: "unspecified",
      }),
      null,
      NOW,
    );

    expect(verdicts(result)).toEqual({
      level: "not_stated",
      role: "doesnt_match",
      pay: "not_stated",
      distance: "not_stated",
      required_skills: "not_stated",
      nice_to_have: "not_stated",
    });
    expect(result.required.missing).toEqual([]);
  });
});
