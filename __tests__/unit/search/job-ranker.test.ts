import { describe, expect, it } from "vitest";
import type { SearchCriteria } from "@/lib/search/criteria";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { rankJob } from "@/lib/search/job-ranker";
import { jobFixture } from "./search-test-fixtures";

const EXACT_OVER_FAMILY_POINTS = 12;

function criteria(overrides: Partial<SearchCriteria> = {}): SearchCriteria {
  return searchCriteriaSchema.parse({
    roles: [{ title: "Backend Engineer" }],
    location: "london",
    workMode: "unspecified",
    ...overrides,
  });
}

describe("rankJob", () => {
  it("gives credit for a requested role in the job title independently of location", () => {
    const search = criteria({
      roles: [{ title: "Data Engineer" }, { title: "backend engineer" }],
    });
    const backend = rankJob(search, jobFixture());
    const designer = rankJob(
      search,
      jobFixture({ title: "Junior UX Designer" }),
    );

    expect(backend.score).toBeGreaterThan(designer.score);
    expect(backend.reasons.join(" ")).toMatch(/backend engineer/i);
  });

  it("ranks a related title from the role's family below an exact title and says which", () => {
    const search = criteria({ roles: [{ title: "Software Engineer" }] });
    const exact = rankJob(search, jobFixture({ title: "Software Engineer" }));
    const related = rankJob(search, jobFixture({ title: "Backend Developer" }));
    const unrelated = rankJob(search, jobFixture({ title: "Data Scientist" }));

    expect(exact.score - related.score).toBe(EXACT_OVER_FAMILY_POINTS);
    expect(related.score).toBeGreaterThan(unrelated.score);
    expect(exact.reasons).toContain("Title matches Software Engineer");
    expect(related.reasons).toContain(
      "Related Backend role to Software Engineer",
    );
    expect(related.fitSummary).not.toMatch(/role/);
  });

  it("prefers an exact match for any role to a family match for another", () => {
    const search = criteria({
      roles: [{ title: "Software Engineer" }, { title: "Backend Engineer" }],
    });
    const rank = rankJob(search, jobFixture({ title: "Backend Engineer" }));

    expect(rank.reasons).toContain("Title matches Backend Engineer");
    expect(rank.reasons.join(" ")).not.toMatch(/Related/);
  });

  it.each([
    ["london", "London, UK", "Cardiff, UK"],
    ["scotland", "Edinburgh", "Belfast"],
  ] as const)(
    "gives higher location credit for %s matches",
    (location, match, other) => {
      const search = criteria({ location, workMode: "hybrid" });
      const inArea = rankJob(search, jobFixture({ locationText: match }));
      const elsewhereInUk = rankJob(
        search,
        jobFixture({ locationText: other }),
      );
      const unknown = rankJob(search, jobFixture({ locationText: null }));

      expect(inArea.score).toBeGreaterThan(elsewhereInUk.score);
      expect(elsewhereInUk.score).toBeGreaterThan(unknown.score);
      expect(unknown.missingInformation.join(" ")).toMatch(/location/i);
    },
  );

  it("gives a confirmed UK remote job more credit than a broader remote region", () => {
    const search = criteria({ workMode: "remote" });
    const inCity = rankJob(
      search,
      jobFixture({ locationText: "Remote - London", workMode: "remote" }),
    );
    const uk = rankJob(
      search,
      jobFixture({ locationText: "Remote - UK", workMode: "remote" }),
    );
    const emea = rankJob(
      search,
      jobFixture({ locationText: "Remote (EMEA)", workMode: "remote" }),
    );
    const unknown = rankJob(
      search,
      jobFixture({ locationText: null, workMode: "remote" }),
    );

    expect(uk.score).toBe(inCity.score);
    expect(uk.score).toBeGreaterThan(emea.score);
    expect(emea.score).toBeGreaterThan(unknown.score);
    expect(emea.reasons.join(" ")).toMatch(/check UK eligibility/i);
  });

  it("recognises the database spelling for an in-office match", () => {
    const listing = jobFixture({ workMode: "in_office" });
    const requested = rankJob(criteria({ workMode: "in-office" }), listing);
    const unspecified = rankJob(criteria(), listing);

    expect(requested.score).toBeGreaterThan(unspecified.score);
  });

  it("compares a valid zero years of experience with junior seniority", () => {
    const search = criteria({
      roles: [{ title: "Backend Engineer", yearsExperience: 0 }],
    });
    const junior = rankJob(search, jobFixture());
    const senior = rankJob(search, jobFixture({ seniority: "senior" }));

    expect(junior.score).toBeGreaterThan(senior.score);
    expect(junior.reasons.join(" ")).toMatch(/experience|junior/i);
  });

  it("names the longest role that appears in the job title", () => {
    const rank = rankJob(
      criteria({
        roles: [
          { title: "Engineer" },
          { title: "Backend Engineer" },
          { title: "Data Engineer" },
        ],
      }),
      jobFixture({ title: "Junior Backend Engineer" }),
    );

    expect(rank.reasons).toContain("Title matches Backend Engineer");
  });

  it("names the first of equally long matching roles in criteria order", () => {
    const rank = rankJob(
      criteria({
        roles: [{ title: "Go" }, { title: "Go Lead" }, { title: "Backend" }],
      }),
      jobFixture({ title: "Backend Go Lead" }),
    );

    expect(rank.reasons).toContain("Title matches Go Lead");
  });

  it("uses the years of the matched role, not another role's years", () => {
    const listing = jobFixture({
      title: "Senior Backend Engineer",
      seniority: "senior",
    });
    const matchedRoleSenior = rankJob(
      criteria({
        roles: [
          { title: "Data Engineer", yearsExperience: 1 },
          { title: "Backend Engineer", yearsExperience: 6 },
        ],
      }),
      listing,
    );
    const otherRoleSenior = rankJob(
      criteria({
        roles: [
          { title: "Data Engineer", yearsExperience: 6 },
          { title: "Backend Engineer", yearsExperience: 1 },
        ],
      }),
      listing,
    );

    expect(matchedRoleSenior.reasons).toContain(
      "Title seniority aligns with your years of experience",
    );
    expect(otherRoleSenior.reasons.join(" ")).not.toMatch(/experience/i);
    expect(matchedRoleSenior.score).toBeGreaterThan(otherRoleSenior.score);
  });

  it("gives no experience reason when the matched role has no years", () => {
    const rank = rankJob(
      criteria({
        roles: [
          { title: "Engineer", yearsExperience: 1 },
          { title: "Backend Engineer" },
        ],
      }),
      jobFixture(),
    );

    expect(rank.reasons.join(" ")).not.toMatch(/experience/i);
  });

  it("gives no experience reason when no role appears in the job title", () => {
    const rank = rankJob(
      criteria({ roles: [{ title: "Data Engineer", yearsExperience: 1 }] }),
      jobFixture(),
    );

    expect(rank.reasons.join(" ")).not.toMatch(/experience/i);
  });

  it("ranks a job at the chosen level above one whose level is unknown", () => {
    const search = criteria({ seniority: "senior" });
    const senior = rankJob(search, jobFixture({ seniority: "senior" }));
    const unknown = rankJob(search, jobFixture({ seniority: "unknown" }));

    expect(senior.score).toBeGreaterThan(unknown.score);
    expect(senior.reasons).toContain("Title seniority matches your level");
    expect(senior.fitSummary).toMatch(/level/);
  });

  it("reports unknown seniority without claiming an experience match", () => {
    const listing = jobFixture({ seniority: "unknown" });
    const withExperience = rankJob(
      criteria({ roles: [{ title: "Backend Engineer", yearsExperience: 4 }] }),
      listing,
    );
    const withoutExperience = rankJob(criteria(), listing);

    expect(withExperience.score).toBe(withoutExperience.score);
    expect(withExperience.missingInformation.join(" ")).toMatch(
      /seniority|experience/i,
    );
    expect(withExperience.reasons.join(" ")).not.toMatch(/experience/i);
  });

  it("credits only evidenced skills and matches them without case sensitivity", () => {
    const listing = jobFixture({
      description: "Build APIs using TYPESCRIPT and Reactivity patterns.",
    });
    const matches = rankJob(
      criteria({ skills: ["TypeScript", "React", "Python"] }),
      listing,
    );
    const evidencedOnly = rankJob(
      criteria({ skills: ["TypeScript"] }),
      listing,
    );
    const noSkills = rankJob(criteria(), listing);

    expect(evidencedOnly.score).toBeGreaterThan(noSkills.score);
    expect(matches.score).toBe(evidencedOnly.score);
    expect(matches.reasons.join(" ")).toMatch(/typescript/i);
    expect(matches.reasons.join(" ")).not.toMatch(/react|python/i);
  });

  it("does not let duplicate skill entries inflate the score", () => {
    const listing = jobFixture();
    const single = rankJob(criteria({ skills: ["TypeScript"] }), listing);
    const repeated = rankJob(
      criteria({ skills: ["TypeScript", "TypeScript", "typescript"] }),
      listing,
    );

    expect(repeated.score).toBe(single.score);
  });

  it.each([
    ["currency", { salaryCurrency: "USD" }],
    ["period", { salaryPeriod: "hour" }],
  ] as const)(
    "requires matching salary %s before crediting the floor",
    (_field, override) => {
      const search = criteria({
        minSalary: 55000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
      });
      const comparable = rankJob(search, jobFixture());
      const incomparable = rankJob(search, jobFixture(override));

      expect(comparable.score).toBeGreaterThan(incomparable.score);
      expect(comparable.reasons.join(" ")).toMatch(/salary|pay/i);
      expect(incomparable.reasons.join(" ")).not.toMatch(/salary|pay/i);
      expect(incomparable.missingInformation.join(" ")).toMatch(/salary|pay/i);
    },
  );

  it("treats an advertised ceiling as known pay but does not use it to meet the floor", () => {
    const maxOnly = jobFixture({ salaryMin: null });
    const noFloor = rankJob(criteria(), maxOnly);
    const withFloor = rankJob(
      criteria({
        minSalary: 55000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
      }),
      maxOnly,
    );

    expect(noFloor.missingInformation.join(" ")).not.toMatch(/salary|pay/i);
    expect(withFloor.missingInformation.join(" ")).toMatch(/salary|pay/i);
    expect(withFloor.reasons.join(" ")).not.toMatch(/salary|pay/i);
  });

  it("keeps scores in range even when a listing lacks all optional evidence", () => {
    const listing = jobFixture({
      title: "Product Designer",
      seniority: "unknown",
      locationText: null,
      workMode: "unspecified",
      salaryMin: null,
      salaryMax: null,
      salaryPeriod: null,
      salaryCurrency: null,
      description: null,
    });
    const score = rankJob(criteria(), listing).score;

    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it("returns a consistent plain-language summary and at most three reasons for a strong fit", () => {
    const search = criteria({
      workMode: "hybrid",
      minSalary: 55000,
      salaryPeriod: "year",
      salaryCurrency: "GBP",
      roles: [{ title: "Backend Engineer", yearsExperience: 1 }],
      skills: ["TypeScript", "Node.js", "AWS", "PostgreSQL"],
    });
    const listing = jobFixture();
    const rank = rankJob(search, listing);

    expect(rank).toHaveProperty("fitSummary", expect.stringMatching(/^[^%]+$/));
    expect(rank.reasons.length).toBeGreaterThan(0);
    expect(rank.reasons.length).toBeLessThanOrEqual(3);
    expect(rank.score).toBeGreaterThanOrEqual(0);
    expect(rank.score).toBeLessThanOrEqual(100);
    expect(rankJob(search, listing)).toEqual(rank);
  });
});
