import { describe, expect, it } from "vitest";
import { RULES_V2_WEIGHTS } from "@/lib/config/parse-config";
import { salaryFit } from "@/lib/domain/scoring/salary-fit";

const GBP_SEARCH = {
  minSalary: 65000,
  salaryCurrency: "GBP",
  salaryPeriod: "year",
} as const;

function job(overrides: Partial<Parameters<typeof salaryFit>[1]> = {}) {
  return {
    salaryMin: 70000,
    salaryMax: 80000,
    salaryCurrency: "GBP",
    salaryPeriod: "year" as const,
    ...overrides,
  };
}

describe("salaryFit", () => {
  it("rewards a listed minimum that meets the user's", () => {
    expect(salaryFit(GBP_SEARCH, job(), RULES_V2_WEIGHTS)).toEqual({
      contribution: {
        feature: "salary",
        points: RULES_V2_WEIGHTS.salaryMeets,
        reason: "Listed salary meets your minimum",
        confirms: "salary",
      },
    });
  });

  it("gives less when only the top of the range meets it", () => {
    expect(
      salaryFit(
        GBP_SEARCH,
        job({ salaryMin: null, salaryMax: 70000 }),
        RULES_V2_WEIGHTS,
      ),
    ).toEqual({
      contribution: {
        feature: "salary",
        points: RULES_V2_WEIGHTS.salaryNear,
        reason: "Top of the listed range meets your minimum",
      },
    });
  });

  it("never compares across currencies", () => {
    expect(
      salaryFit(GBP_SEARCH, job({ salaryCurrency: "EUR" }), RULES_V2_WEIGHTS),
    ).toEqual({
      missing: "Salary not comparable in your chosen currency and period",
    });
  });

  it("notes a salary that is not listed", () => {
    expect(
      salaryFit(
        GBP_SEARCH,
        job({ salaryMin: null, salaryMax: null }),
        RULES_V2_WEIGHTS,
      ),
    ).toEqual({ missing: "Salary not listed" });
  });
});
