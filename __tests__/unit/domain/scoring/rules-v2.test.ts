import { describe, expect, it } from "vitest";
import type { Job } from "@/db/job-schema";
import { RULES_V2_WEIGHTS } from "@/lib/config/parse-config";
import { scoreJobV2 } from "@/lib/domain/scoring/rules-v2";
import type { SearchCriteria } from "@/lib/search/criteria";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { jobFixture } from "../../search/search-test-fixtures";

const NOW = new Date("2026-12-24T09:00:00Z");
const LONG_AGO = new Date("2026-09-01T09:00:00Z");

function criteria(overrides: Partial<SearchCriteria> = {}): SearchCriteria {
  return searchCriteriaSchema.parse({
    roles: [{ title: "Software Engineer", yearsExperience: 5 }],
    location: "uk",
    workMode: "remote",
    skills: ["TypeScript"],
    minSalary: 50000,
    salaryCurrency: "GBP",
    salaryPeriod: "year",
    ...overrides,
  });
}

function score(search: SearchCriteria, job: Partial<Job>) {
  return scoreJobV2(search, jobFixture(job), RULES_V2_WEIGHTS, NOW);
}

const INTERNSHIP_MATCHING_EVERYTHING_ELSE: Partial<Job> = {
  title: "Software Engineer Intern",
  seniority: "intern",
  workMode: "remote",
  salaryMin: 60000,
  salaryMax: 70000,
  description: "Requirements\nTypeScript.",
  postedAt: NOW,
  firstSeenAt: NOW,
};

const MID_ROLE_MATCHING_ONLY_THE_TITLE: Partial<Job> = {
  title: "Software Engineer",
  seniority: "mid",
  locationText: "Berlin, Germany",
  workMode: "in_office",
  salaryMin: 30000,
  salaryMax: 35000,
  description: "Build services in Go.",
  postedAt: LONG_AGO,
  firstSeenAt: LONG_AGO,
};

describe("scoreJobV2", () => {
  it.each([5, 8, 12])(
    "ranks an internship below a mid-level role matching only the title for %i years",
    (years) => {
      const search = criteria({
        roles: [{ title: "Software Engineer", yearsExperience: years }],
      });

      expect(
        score(search, INTERNSHIP_MATCHING_EVERYTHING_ELSE).score,
      ).toBeLessThan(score(search, MID_ROLE_MATCHING_ONLY_THE_TITLE).score);
    },
  );

  it("gives jobs that differ in skills, location and salary different reasons", () => {
    const search = criteria();
    const skilled = score(search, {
      title: "Software Engineer",
      seniority: "unknown",
      description: "Requirements\nTypeScript.",
      salaryMin: 30000,
      salaryMax: 30000,
    });
    const wellPaid = score(search, {
      title: "Software Engineer",
      seniority: "unknown",
      description: "We use Go.",
      locationText: "Remote (EMEA)",
      salaryMin: 90000,
      salaryMax: 100000,
    });

    expect(skilled.reasons).not.toEqual(wellPaid.reasons);
    expect(skilled.reasons).toContain("Asks for TypeScript");
    expect(wellPaid.reasons).toContain("Listed salary meets your minimum");
  });

  it("names the listed place when the search covers the whole UK", () => {
    expect(
      score(criteria(), { title: "Software Engineer", locationText: "Leeds" })
        .reasons,
    ).toContain("Listed location includes Leeds");
  });

  it("uses only the matched role's years for seniority", () => {
    const search = criteria({
      roles: [
        { title: "Backend Engineer", yearsExperience: 6 },
        { title: "Data Analyst" },
      ],
    });
    const analyst = score(search, {
      title: "Senior Data Analyst",
      seniority: "senior",
    });

    expect(analyst.reasons.join(" ")).not.toMatch(/Seniority/);
    expect(analyst.missingInformation.join(" ")).not.toMatch(/experience/);
  });

  it("puts the seniority gap first among the things to check and keeps the v1 notes", () => {
    const search = criteria({
      roles: [{ title: "Software Engineer", yearsExperience: 1 }],
    });
    const lead = score(search, {
      title: "Lead Software Engineer",
      seniority: "lead",
      salaryMin: null,
      salaryMax: null,
    });

    expect(lead.missingInformation).toEqual([
      "Asks for more experience than your 1 year as Software Engineer",
      "Salary not listed",
    ]);
  });

  it("summarises the confirmed matches and stays within the score range", () => {
    const search = criteria();
    const strong = score(search, {
      title: "Software Engineer",
      seniority: "senior",
      workMode: "remote",
      salaryMin: 60000,
      salaryMax: 70000,
      description: "Requirements\nTypeScript.",
      postedAt: NOW,
    });

    expect(strong.fitSummary).toBe(
      "Matches your role, experience and location",
    );
    expect(strong.score).toBeLessThanOrEqual(100);
    expect(strong.reasons).toHaveLength(3);
  });
});
