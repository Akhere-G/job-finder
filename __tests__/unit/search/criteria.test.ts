import { describe, expect, it } from "vitest";
import { searchCriteriaSchema } from "@/lib/search/criteria";

const validCriteria = {
  roles: ["Backend Engineer"],
  location: "london",
  workMode: "hybrid",
};

function issuePaths(input: unknown): string[] {
  const result = searchCriteriaSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => issue.path.join("."));
}

describe("searchCriteriaSchema", () => {
  it("accepts minimal criteria and defaults limit to 20", () => {
    const result = searchCriteriaSchema.safeParse(validCriteria);
    expect(result.success && result.data.limit).toBe(20);
  });

  it("rejects a salary without period and currency", () => {
    const paths = issuePaths({ ...validCriteria, minSalary: 55000 });
    expect(paths).toContain("salaryPeriod");
    expect(paths).toContain("salaryCurrency");
  });

  it("accepts a salary with period and currency", () => {
    const result = searchCriteriaSchema.safeParse({
      ...validCriteria,
      minSalary: 55000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
    });
    expect(result.success).toBe(true);
  });

  it("rejects unknown fields", () => {
    expect(issuePaths({ ...validCriteria, extra: true })).toEqual([""]);
  });

  it("rejects locations outside the UK list", () => {
    expect(issuePaths({ ...validCriteria, location: "paris" })).toEqual([
      "location",
    ]);
  });

  it("requires a work mode", () => {
    expect(issuePaths({ roles: ["Dev"], location: "uk" })).toEqual([
      "workMode",
    ]);
  });

  it.each([
    ["no roles", { roles: [] }, "roles"],
    ["six roles", { roles: ["a", "b", "c", "d", "e", "f"] }, "roles"],
    ["blank role", { roles: ["   "] }, "roles.0"],
    ["long role", { roles: ["x".repeat(61)] }, "roles.0"],
    ["sixteen skills", { skills: Array(16).fill("go") }, "skills"],
    ["long skill", { skills: ["x".repeat(41)] }, "skills.0"],
    ["fractional years", { yearsExperience: 1.5 }, "yearsExperience"],
    ["years above 50", { yearsExperience: 51 }, "yearsExperience"],
    ["zero salary", { minSalary: 0 }, "minSalary"],
    ["limit below 10", { limit: 9 }, "limit"],
    ["limit above 20", { limit: 21 }, "limit"],
  ])("enforces caps: %s", (_name, override, path) => {
    expect(issuePaths({ ...validCriteria, ...override })).toContain(path);
  });
});
