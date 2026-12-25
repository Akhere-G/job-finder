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
  it("reads a version 2 snapshot as role objects in stored order, leaving out null years", () => {
    expect(toSearchCriteria(VERSION_2_SNAPSHOT)).toEqual({
      roles: [
        { title: "frontend engineer", yearsExperience: 3 },
        { title: "backend engineer" },
      ],
      location: "london",
      workMode: "hybrid",
      minSalary: 55000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
      skills: ["react", "typescript"],
      limit: MAX_LIMIT,
    });
  });

  it("reads a version 1 snapshot, giving every role the old years of experience", () => {
    const criteria = toSearchCriteria({
      schemaVersion: 1,
      roles: ["backend engineer", "data engineer"],
      location: "london",
      workMode: "remote",
      yearsExperience: 4,
      minSalary: null,
      salaryPeriod: null,
      salaryCurrency: null,
      skills: [],
    });

    expect(criteria).toEqual({
      roles: [
        { title: "backend engineer", yearsExperience: 4 },
        { title: "data engineer", yearsExperience: 4 },
      ],
      location: "london",
      workMode: "remote",
      skills: [],
      limit: MAX_LIMIT,
    });
  });

  it("reads a version 1 snapshot without years as roles without years", () => {
    const criteria = toSearchCriteria({
      schemaVersion: 1,
      roles: ["backend engineer"],
      location: "london",
      workMode: "remote",
      yearsExperience: null,
      skills: [],
    });

    expect(criteria.roles).toEqual([{ title: "backend engineer" }]);
    expect(criteria).not.toHaveProperty("yearsExperience");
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
