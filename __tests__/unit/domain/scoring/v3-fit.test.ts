import { describe, expect, it } from "vitest";
import type { Job } from "@/db/job-schema";
import type {
  JobInsightsForScoring,
  ScoringProfile,
} from "@/lib/domain/scoring/rules-v3";
import { explainFitV3 } from "@/lib/domain/scoring/v3-fit";
import {
  FINTECH_SCALEUP,
  MID_FRONTEND_EXPERIENCE,
  NOW,
  scorableJob,
  scoringProfile,
} from "./v3-test-fixtures";

function profile(overrides: Partial<ScoringProfile> = {}): ScoringProfile {
  return scoringProfile({
    experiences: [
      { ...MID_FRONTEND_EXPERIENCE, skills: ["React", "TypeScript"] },
    ],
    projects: [{ skills: ["Next.js"] }],
    ...overrides,
  });
}

function job(overrides: Partial<Job> = {}) {
  return scorableJob(overrides);
}

const INSIGHTS: JobInsightsForScoring = {
  requiredSkills: ["React", "TypeScript", "Storybook"],
  niceToHaveSkills: ["Next.js", "GraphQL"],
  minYearsRequired: null,
  seniorityHint: null,
  companyValues: [],
  benefits: [],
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
      experience: "matches",
      pay: "matches",
      distance: "matches",
      required_skills: "partial",
      nice_to_have: "partial",
      company: "not_stated",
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
      experience: "matches",
      pay: "not_stated",
      distance: "not_stated",
      required_skills: "not_stated",
      nice_to_have: "not_stated",
      company: "not_stated",
    });
    expect(result.required.missing).toEqual([]);
  });

  it("says which past role is like this one", () => {
    const result = explainFitV3(profile(), job(), INSIGHTS, NOW);

    expect(detailOf(result, "experience")).toBe(
      "You've worked as Frontend Engineer",
    );
  });

  it("asks for experience when the Profile has none", () => {
    const result = explainFitV3(profile({ experiences: [] }), job(), null, NOW);

    expect(detailOf(result, "experience")).toBe(
      "Add your experience to your Profile to compare",
    );
  });

  it("explains the company against the person's preferences", () => {
    const fintech = scorableJob({}, FINTECH_SCALEUP);
    const liked = explainFitV3(
      profile({ desiredSectors: ["fintech"], companySizes: ["scaleup"] }),
      fintech,
      INSIGHTS,
      NOW,
    );
    const avoided = explainFitV3(
      profile({ unwantedSectors: ["fintech"] }),
      fintech,
      INSIGHTS,
      NOW,
    );

    expect(liked.rows.at(-1)).toEqual({
      criterion: "company",
      verdict: "matches",
      detail: "In a sector you like: Fintech. A company size you prefer.",
    });
    expect(avoided.rows.at(-1)).toMatchObject({
      verdict: "doesnt_match",
      detail: "Fintech is a sector you avoid.",
    });
  });
});

function detailOf(result: ReturnType<typeof explainFitV3>, criterion: string) {
  return result.rows.find((row) => row.criterion === criterion)?.detail;
}
