import { describe, expect, it } from "vitest";
import { canonicaliseCriteria } from "@/lib/domain/canonicalise-criteria";
import type { SearchCriteria } from "@/lib/search/criteria";

const MINIMAL_CRITERIA: SearchCriteria = {
  roles: ["backend engineer"],
  location: "london",
  workMode: "hybrid",
  limit: 20,
};

function criteriaWith(overrides: Partial<SearchCriteria>): SearchCriteria {
  return { ...MINIMAL_CRITERIA, ...overrides };
}

describe("canonicaliseCriteria", () => {
  it("lowercases, trims, deduplicates and sorts roles", () => {
    const canonical = canonicaliseCriteria(
      criteriaWith({
        roles: [
          "  Frontend Engineer ",
          "backend engineer",
          "FRONTEND engineer",
        ],
      }),
    );

    expect(canonical.roles).toEqual(["backend engineer", "frontend engineer"]);
  });

  it("lowercases, trims, deduplicates and sorts skills", () => {
    const canonical = canonicaliseCriteria(
      criteriaWith({ skills: [" TypeScript", "react", "REACT ", "Node.js"] }),
    );

    expect(canonical.skills).toEqual(["node.js", "react", "typescript"]);
  });

  it("returns the canonical shape with null and empty defaults for absent fields", () => {
    expect(canonicaliseCriteria(MINIMAL_CRITERIA)).toEqual({
      schemaVersion: 1,
      roles: ["backend engineer"],
      location: "london",
      workMode: "hybrid",
      yearsExperience: null,
      minSalary: null,
      salaryPeriod: null,
      salaryCurrency: null,
      skills: [],
    });
  });

  it("keeps the optional fields that were given", () => {
    const canonical = canonicaliseCriteria(
      criteriaWith({
        yearsExperience: 0,
        minSalary: 55000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
      }),
    );

    expect(canonical).toMatchObject({
      yearsExperience: 0,
      minSalary: 55000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
    });
  });

  it("drops the result limit", () => {
    const canonical = canonicaliseCriteria(criteriaWith({ limit: 10 }));

    expect(canonical).not.toHaveProperty("limit");
  });

  it("gives the same result when canonicalised twice", () => {
    const once = canonicaliseCriteria(
      criteriaWith({ roles: ["B Role", "a role"], skills: ["Go", "go"] }),
    );

    expect(canonicaliseCriteria({ ...once, limit: 20 })).toEqual(once);
  });

  it("does not change the input", () => {
    const input = criteriaWith({ roles: ["Zebra", "apple"] });

    canonicaliseCriteria(input);

    expect(input.roles).toEqual(["Zebra", "apple"]);
  });
});
