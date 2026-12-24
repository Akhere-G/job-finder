import { describe, expect, it } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { summariseCriteria } from "@/lib/searches/criteria-summary";

function criteria(input: Record<string, unknown>) {
  return searchCriteriaSchema.parse({
    roles: ["Backend Engineer"],
    location: "london",
    workMode: "unspecified",
    ...input,
  });
}

describe("summariseCriteria", () => {
  it("lists roles and the location without a work mode when there is no preference", () => {
    expect(
      summariseCriteria(criteria({ roles: ["Backend Engineer", "Platform"] })),
    ).toEqual(["Backend Engineer, Platform", "London"]);
  });

  it("names the work mode, experience, salary floor and skills when they were set", () => {
    const summary = summariseCriteria(
      criteria({
        location: "uk",
        workMode: "hybrid",
        yearsExperience: 3,
        minSalary: 50000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
        skills: ["typescript", "postgres"],
      }),
    );

    expect(summary).toEqual([
      "Backend Engineer",
      "Anywhere in the UK",
      "Hybrid",
      "3 years of experience",
      "From £50,000 per year",
      "Skills: typescript, postgres",
    ]);
  });

  it("says one year in the singular", () => {
    expect(summariseCriteria(criteria({ yearsExperience: 1 }))).toContain(
      "1 year of experience",
    );
  });

  it("names the chosen level", () => {
    expect(summariseCriteria(criteria({ seniority: "mid" }))).toContain(
      "Mid-level",
    );
  });
});
