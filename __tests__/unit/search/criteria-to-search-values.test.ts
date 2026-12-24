import { describe, expect, it } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import {
  criteriaToSearchValues,
  parseSearchValues,
  readSearchValues,
  searchHref,
} from "@/lib/search/search-query";

describe("criteriaToSearchValues", () => {
  it("turns stored criteria into form values that parse back to the same criteria", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: ["Backend Engineer"],
      location: "london",
      workMode: "hybrid",
      yearsExperience: 4,
      minSalary: 60000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
      skills: ["typescript"],
    });

    const values = criteriaToSearchValues(criteria);

    expect(values).toMatchObject({
      yearsExperience: "4",
      minSalary: "60000",
      skills: ["typescript"],
    });
    expect(parseSearchValues(values)).toEqual({
      success: true,
      data: criteria,
    });
  });

  it("leaves the optional fields empty when they were not set", () => {
    const values = criteriaToSearchValues(
      searchCriteriaSchema.parse({
        roles: ["Designer"],
        location: "uk",
        workMode: "unspecified",
      }),
    );

    expect(values).toMatchObject({
      yearsExperience: "",
      minSalary: "",
      skills: [],
    });
  });

  it("carries a chosen level through form values and the results URL", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: ["Backend Engineer"],
      location: "london",
      workMode: "hybrid",
      seniority: "senior",
    });

    const values = criteriaToSearchValues(criteria);
    const href = searchHref("/jobs", criteria);
    const query = new URLSearchParams(href.split("?")[1]);

    expect(values.seniority).toBe("senior");
    expect(query.get("seniority")).toBe("senior");
    expect(parseSearchValues(readSearchValues(query)).data).toEqual(criteria);
    expect(
      parseSearchValues({ ...values, seniority: "" }).data,
    ).not.toHaveProperty("seniority");
  });
});
