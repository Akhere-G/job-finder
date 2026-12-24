import { describe, expect, it } from "vitest";
import { toSearchCriteria } from "@/lib/domain/to-search-criteria";
import { MAX_LIMIT } from "@/lib/search/criteria";

const VERSION_2_SNAPSHOT = {
  schemaVersion: 2,
  roles: [
    { title: "frontend engineer", yearsExperience: 3 },
    { title: "backend engineer", yearsExperience: null },
  ],
  location: "london",
  workMode: "hybrid",
  minSalary: 55000,
  salaryPeriod: "year",
  salaryCurrency: "GBP",
  skills: ["react", "typescript"],
};

describe("toSearchCriteria", () => {
  it("reads a version 1 snapshot, dropping null fields and setting the maximum limit", () => {
    const criteria = toSearchCriteria({
      schemaVersion: 1,
      roles: ["backend engineer"],
      location: "london",
      workMode: "remote",
      yearsExperience: 4,
      minSalary: null,
      salaryPeriod: null,
      salaryCurrency: null,
      skills: [],
    });

    expect(criteria).toEqual({
      roles: ["backend engineer"],
      location: "london",
      workMode: "remote",
      yearsExperience: 4,
      skills: [],
      limit: MAX_LIMIT,
    });
  });

  it("reads a version 2 snapshot as role titles in stored order with the other fields unchanged", () => {
    expect(toSearchCriteria(VERSION_2_SNAPSHOT)).toEqual({
      roles: ["frontend engineer", "backend engineer"],
      location: "london",
      workMode: "hybrid",
      yearsExperience: 3,
      minSalary: 55000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
      skills: ["react", "typescript"],
      limit: MAX_LIMIT,
    });
  });

  it("takes the largest role years from a version 2 snapshot", () => {
    const criteria = toSearchCriteria({
      ...VERSION_2_SNAPSHOT,
      roles: [
        { title: "frontend engineer", yearsExperience: 2 },
        { title: "backend engineer", yearsExperience: 7 },
        { title: "platform engineer", yearsExperience: 0 },
      ],
    });

    expect(criteria.yearsExperience).toBe(7);
  });

  it("leaves years out when no role in a version 2 snapshot has years", () => {
    const criteria = toSearchCriteria({
      ...VERSION_2_SNAPSHOT,
      roles: [
        { title: "frontend engineer", yearsExperience: null },
        { title: "backend engineer", yearsExperience: null },
      ],
    });

    expect(criteria.roles).toEqual(["frontend engineer", "backend engineer"]);
    expect(criteria.yearsExperience).toBeUndefined();
  });

  it("rejects a version 2 snapshot with a role that has no title", () => {
    expect(() =>
      toSearchCriteria({
        ...VERSION_2_SNAPSHOT,
        roles: [{ yearsExperience: 3 }],
      }),
    ).toThrow();
  });
});
