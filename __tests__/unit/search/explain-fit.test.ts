import { describe, expect, it } from "vitest";
import type { SearchCriteria } from "@/lib/search/criteria";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { explainFit, type FitRow } from "@/lib/search/explain-fit";
import { rankJob } from "@/lib/search/job-ranker";
import { jobFixture } from "./search-test-fixtures";

function criteria(overrides: Partial<SearchCriteria> = {}): SearchCriteria {
  return searchCriteriaSchema.parse({
    roles: ["Backend Engineer"],
    location: "london",
    workMode: "hybrid",
    ...overrides,
  });
}

function row(rows: FitRow[], criterion: FitRow["criterion"]) {
  return rows.find((fitRow) => fitRow.criterion === criterion);
}

describe("explainFit", () => {
  it("marks each requested criterion the job meets as matching", () => {
    const { rows } = explainFit(
      criteria({
        yearsExperience: 1,
        minSalary: 50000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
        skills: ["TypeScript"],
      }),
      jobFixture(),
    );

    expect(rows).toEqual([
      {
        criterion: "role",
        verdict: "matches",
        detail: "Title matches Backend Engineer",
      },
      {
        criterion: "location",
        verdict: "matches",
        detail: "Listed location includes London",
      },
      {
        criterion: "work_mode",
        verdict: "matches",
        detail: "Matches your preferred work mode",
      },
      {
        criterion: "experience",
        verdict: "matches",
        detail: "Title seniority aligns with your years of experience",
      },
      {
        criterion: "salary",
        verdict: "matches",
        detail: "Listed salary meets your minimum",
      },
      {
        criterion: "skills",
        verdict: "matches",
        detail: "Description mentions TypeScript",
      },
    ]);
  });

  it("says in words which requested criteria the job does not meet", () => {
    const { rows, fitSummary } = explainFit(
      criteria({
        roles: ["Data Scientist"],
        workMode: "remote",
        yearsExperience: 10,
        minSalary: 90000,
        salaryPeriod: "year",
        salaryCurrency: "GBP",
        skills: ["Haskell"],
      }),
      jobFixture({ locationText: "Cardiff, UK" }),
    );

    expect(row(rows, "role")?.verdict).toBe("doesnt_match");
    expect(row(rows, "work_mode")).toMatchObject({
      verdict: "doesnt_match",
      detail: "Listed as hybrid",
    });
    expect(row(rows, "experience")?.verdict).toBe("doesnt_match");
    expect(row(rows, "salary")).toMatchObject({
      verdict: "doesnt_match",
      detail: "Listed salary is below your minimum",
    });
    expect(row(rows, "skills")).toMatchObject({
      verdict: "doesnt_match",
      detail: "Description doesn't mention your skills",
    });
    expect(fitSummary).not.toMatch(/^Matches/);
  });

  it("marks a job outside the UK as not matching the location", () => {
    const { rows } = explainFit(
      criteria(),
      jobFixture({ locationText: "Berlin, Germany" }),
    );

    expect(row(rows, "location")).toMatchObject({
      verdict: "doesnt_match",
      detail: "Listed location is outside the UK",
    });
  });

  it("marks a location that needs checking as partly matching", () => {
    const { rows } = explainFit(
      criteria({ workMode: "remote" }),
      jobFixture({ locationText: "Remote - EMEA", workMode: "remote" }),
    );

    expect(row(rows, "location")).toMatchObject({
      verdict: "partial",
      detail: "Remote (EMEA) — check UK eligibility",
    });
  });

  it("marks information the posting leaves out as not stated", () => {
    const { rows } = explainFit(
      criteria({ skills: ["TypeScript"] }),
      jobFixture({
        locationText: null,
        workMode: "unspecified",
        seniority: "unknown",
        salaryMin: null,
        salaryMax: null,
        description: null,
      }),
    );

    expect(rows.filter((fitRow) => fitRow.verdict === "not_stated")).toEqual([
      {
        criterion: "location",
        verdict: "not_stated",
        detail: "Job location unknown",
      },
      {
        criterion: "work_mode",
        verdict: "not_stated",
        detail: "Work mode not listed",
      },
      {
        criterion: "experience",
        verdict: "not_stated",
        detail: "Job seniority unknown",
      },
      {
        criterion: "salary",
        verdict: "not_stated",
        detail: "Salary not listed",
      },
      {
        criterion: "skills",
        verdict: "not_stated",
        detail: "Job description not listed",
      },
    ]);
  });

  it("leaves out criteria the search did not ask about", () => {
    const { rows } = explainFit(
      criteria({ workMode: "unspecified" }),
      jobFixture(),
    );

    expect(rows.map((fitRow) => fitRow.criterion)).toEqual([
      "role",
      "location",
    ]);
  });

  it("agrees with the ranker's fit summary, reasons and missing information", () => {
    const search = criteria({
      yearsExperience: 1,
      skills: ["TypeScript", "Go"],
    });
    const job = jobFixture({ salaryMin: null, salaryMax: null });
    const explanation = explainFit(search, job);
    const rank = rankJob(search, job);

    expect(explanation.fitSummary).toBe(rank.fitSummary);
    for (const reason of rank.reasons) {
      expect(explanation.rows.map((fitRow) => fitRow.detail)).toContain(reason);
    }
    expect(
      explanation.rows
        .filter((fitRow) => fitRow.verdict === "not_stated")
        .map((fitRow) => fitRow.detail),
    ).toEqual(rank.missingInformation);
  });
});
