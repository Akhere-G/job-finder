import { describe, expect, it } from "vitest";
import {
  canonicaliseCriteria,
  CRITERIA_SCHEMA_VERSION,
} from "@/lib/domain/canonicalise-criteria";
import type { SearchCriteria } from "@/lib/search/criteria";

const MINIMAL_CRITERIA: SearchCriteria = {
  roles: [{ title: "backend engineer" }],
  location: "london",
  workMode: "hybrid",
  limit: 20,
};

function criteriaWith(overrides: Partial<SearchCriteria>): SearchCriteria {
  return { ...MINIMAL_CRITERIA, ...overrides };
}

describe("canonicaliseCriteria", () => {
  it("is schema version 2", () => {
    expect(CRITERIA_SCHEMA_VERSION).toBe(2);
  });

  it("lowercases, trims, merges and sorts roles, keeping each role's years", () => {
    const canonical = canonicaliseCriteria(
      criteriaWith({
        roles: [
          { title: "  Frontend Engineer ", yearsExperience: 2 },
          { title: "backend engineer" },
          { title: "FRONTEND engineer", yearsExperience: 5 },
          { title: "Data Engineer", yearsExperience: 0 },
        ],
      }),
    );

    expect(canonical.roles).toEqual([
      { title: "backend engineer", yearsExperience: null },
      { title: "data engineer", yearsExperience: 0 },
      { title: "frontend engineer", yearsExperience: 5 },
    ]);
  });

  it("lowercases, trims, deduplicates and sorts skills", () => {
    const canonical = canonicaliseCriteria(
      criteriaWith({ skills: [" TypeScript", "react", "REACT ", "Node.js"] }),
    );

    expect(canonical.skills).toEqual(["node.js", "react", "typescript"]);
  });

  it("returns the canonical shape with null and empty defaults for absent fields", () => {
    expect(canonicaliseCriteria(MINIMAL_CRITERIA)).toEqual({
      schemaVersion: 2,
      roles: [{ title: "backend engineer", yearsExperience: null }],
      location: "london",
      workMode: "hybrid",
      minSalary: null,
      salaryPeriod: null,
      salaryCurrency: null,
      skills: [],
    });
  });

  it("keeps the optional fields that were given", () => {
    const canonical = canonicaliseCriteria(
      criteriaWith({
        minSalary: 55000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
      }),
    );

    expect(canonical).toMatchObject({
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
      criteriaWith({
        roles: [{ title: "B Role", yearsExperience: 3 }, { title: "a role" }],
        skills: ["Go", "go"],
      }),
    );
    const again = canonicaliseCriteria({
      ...once,
      roles: once.roles.map(({ title, yearsExperience }) => ({
        title,
        ...(yearsExperience !== null && { yearsExperience }),
      })),
      limit: 20,
    });

    expect(again).toEqual(once);
  });

  it("does not change the input", () => {
    const input = criteriaWith({
      roles: [{ title: "Zebra" }, { title: "apple", yearsExperience: 1 }],
    });

    canonicaliseCriteria(input);

    expect(input.roles).toEqual([
      { title: "Zebra" },
      { title: "apple", yearsExperience: 1 },
    ]);
  });
});
