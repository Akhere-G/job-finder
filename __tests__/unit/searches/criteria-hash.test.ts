import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicaliseCriteria } from "@/lib/domain/canonicalise-criteria";
import { criteriaHash } from "@/lib/searches/criteria-hash";
import type { SearchCriteria } from "@/lib/search/criteria";

const SHA_256_HEX = /^[0-9a-f]{64}$/;

const CRITERIA: SearchCriteria = {
  roles: ["backend engineer", "platform engineer"],
  location: "london",
  workMode: "hybrid",
  yearsExperience: 4,
  minSalary: 60000,
  salaryPeriod: "year",
  salaryCurrency: "GBP",
  skills: ["react", "typescript"],
  limit: 20,
};

function hashOf(criteria: SearchCriteria): string {
  return criteriaHash(canonicaliseCriteria(criteria));
}

describe("criteriaHash", () => {
  it("returns 64 lowercase hexadecimal characters", () => {
    expect(hashOf(CRITERIA)).toMatch(SHA_256_HEX);
  });

  it("is the same for the same criteria", () => {
    expect(hashOf(CRITERIA)).toBe(hashOf({ ...CRITERIA }));
  });

  it("ignores the order of the keys", () => {
    const canonical = canonicaliseCriteria(CRITERIA);
    const reordered = {
      skills: canonical.skills,
      salaryCurrency: canonical.salaryCurrency,
      salaryPeriod: canonical.salaryPeriod,
      minSalary: canonical.minSalary,
      yearsExperience: canonical.yearsExperience,
      workMode: canonical.workMode,
      location: canonical.location,
      roles: canonical.roles,
      schemaVersion: canonical.schemaVersion,
    };

    expect(Object.keys(reordered)).not.toEqual(Object.keys(canonical));
    expect(criteriaHash(reordered)).toBe(criteriaHash(canonical));
  });

  it("orders keys by UTF-16 code unit so the hash does not depend on the locale", () => {
    const canonical = canonicaliseCriteria(CRITERIA);
    const withMixedCaseKeys = { ...canonical, alpha: 1, Zeta: 2 };
    const expectedJson = JSON.stringify({
      Zeta: 2,
      alpha: 1,
      location: canonical.location,
      minSalary: canonical.minSalary,
      roles: canonical.roles,
      salaryCurrency: canonical.salaryCurrency,
      salaryPeriod: canonical.salaryPeriod,
      schemaVersion: canonical.schemaVersion,
      skills: canonical.skills,
      workMode: canonical.workMode,
      yearsExperience: canonical.yearsExperience,
    });

    expect(criteriaHash(withMixedCaseKeys)).toBe(
      createHash("sha256").update(expectedJson).digest("hex"),
    );
  });

  it("gives one hash to reordered, differently cased and duplicated criteria", () => {
    const scrambled: SearchCriteria = {
      ...CRITERIA,
      roles: [" Platform Engineer", "BACKEND ENGINEER", "backend engineer"],
      skills: ["TypeScript", "React", "react "],
    };

    expect(hashOf(scrambled)).toBe(hashOf(CRITERIA));
  });

  it("ignores the result limit", () => {
    expect(hashOf({ ...CRITERIA, limit: 10 })).toBe(hashOf(CRITERIA));
  });

  it.each([
    { field: "a role", change: { roles: ["data engineer"] } },
    { field: "the location", change: { location: "leeds" } },
    { field: "the work mode", change: { workMode: "remote" } },
    { field: "the years of experience", change: { yearsExperience: 5 } },
    { field: "the minimum salary", change: { minSalary: 65000 } },
    { field: "a skill", change: { skills: ["react"] } },
  ] satisfies { field: string; change: Partial<SearchCriteria> }[])(
    "changes when $field changes",
    ({ change }) => {
      expect(hashOf({ ...CRITERIA, ...change })).not.toBe(hashOf(CRITERIA));
    },
  );

  it("keeps the hash of criteria saved before levels existed and changes it when a level is set", () => {
    expect(hashOf(CRITERIA)).toBe(
      "540a46edc65f5f38dcd8c8fe576e65e415dbedbcff405ef737fd59fa118ef192",
    );
    expect(hashOf({ ...CRITERIA, seniority: "senior" })).not.toBe(
      hashOf(CRITERIA),
    );
  });
});
