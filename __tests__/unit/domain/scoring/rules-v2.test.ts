import { describe, expect, it } from "vitest";
import type { Job } from "@/db/job-schema";
import { RULES_V2_WEIGHTS } from "@/lib/config/parse-config";
import { scoreJobV2 } from "@/lib/domain/scoring/rules-v2";
import type { SearchCriteria } from "@/lib/search/criteria";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { jobFixture } from "../../search/search-test-fixtures";

const NOW = new Date("2026-12-24T09:00:00Z");

function criteria(overrides: Partial<SearchCriteria> = {}): SearchCriteria {
  return searchCriteriaSchema.parse({
    roles: [{ title: "Software Engineer" }],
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

describe("scoreJobV2", () => {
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

  it("keeps the v1 notes and never claims an experience gap", () => {
    const search = criteria();
    const lead = score(search, {
      title: "Lead Software Engineer",
      seniority: "lead",
      salaryMin: null,
      salaryMax: null,
    });

    expect(lead.missingInformation).toEqual(["Salary not listed"]);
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

    expect(strong.fitSummary).toBe("Matches your role, location and salary");
    expect(strong.score).toBeLessThanOrEqual(100);
    expect(strong.reasons).toHaveLength(3);
  });
});
