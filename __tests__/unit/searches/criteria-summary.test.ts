import { describe, expect, it } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { summariseCriteria } from "@/lib/searches/criteria-summary";

function criteria(input: Record<string, unknown>) {
  return searchCriteriaSchema.parse({
    roles: [{ title: "Backend Engineer" }],
    location: "london",
    workMode: "unspecified",
    ...input,
  });
}

describe("summariseCriteria", () => {
  it("lists roles and the location without a work mode when there is no preference", () => {
    expect(
      summariseCriteria(
        criteria({
          roles: [{ title: "Backend Engineer" }, { title: "Platform" }],
        }),
      ),
    ).toEqual(["Backend Engineer, Platform", "London"]);
  });

  it("names each role's years, the work mode, salary floor and skills when they were set", () => {
    const summary = summariseCriteria(
      criteria({
        roles: [
          { title: "Backend Engineer", yearsExperience: 5 },
          { title: "Data Engineer" },
        ],
        location: "uk",
        workMode: "hybrid",
        minSalary: 50000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
        skills: ["typescript", "postgres"],
      }),
    );

    expect(summary).toEqual([
      "Backend Engineer (5 years), Data Engineer",
      "Anywhere in the UK",
      "Hybrid",
      "From £50,000 per year",
      "Skills: typescript, postgres",
    ]);
  });

  it("says one year in the singular", () => {
    expect(
      summariseCriteria(
        criteria({ roles: [{ title: "Intern", yearsExperience: 1 }] }),
      )[0],
    ).toBe("Intern (1 year)");
  });

  it("names the chosen level", () => {
    expect(summariseCriteria(criteria({ seniority: "mid" }))).toContain(
      "Mid-level",
    );
  });
});
