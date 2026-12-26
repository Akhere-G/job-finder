import { describe, expect, it } from "vitest";
import type { Job } from "@/db/job-schema";
import {
  assessJobV3,
  type JobInsightsForScoring,
  type ScoringProfile,
} from "@/lib/domain/scoring/rules-v3";
import { jobFixture } from "../../search/search-test-fixtures";

const NOW = new Date("2026-12-25T09:00:00Z");
const LONG_AGO = new Date("2026-09-01T09:00:00Z");

const MID_FRONTEND_EXPERIENCE = {
  title: "Frontend Engineer",
  startMonth: "2023-01-01",
  endMonth: null,
  isCurrent: true,
  skills: ["React", "TypeScript", "CSS"],
};

function profile(overrides: Partial<ScoringProfile> = {}): ScoringProfile {
  return {
    targetRoles: ["Frontend Engineer"],
    minimumPay: 50000,
    payCurrency: "GBP",
    payPeriod: "year",
    homeTownKey: "reading",
    maxDistanceMiles: 50,
    willingToRelocate: true,
    workModes: ["remote", "hybrid"],
    experiences: [MID_FRONTEND_EXPERIENCE],
    projects: [],
    extraSkills: [],
    ...overrides,
  };
}

function job(overrides: Partial<Job> = {}): Job {
  return jobFixture({
    title: "Frontend Engineer",
    seniority: "mid",
    locationText: "London, UK",
    jobLocationKeys: ["london"],
    workMode: "hybrid",
    salaryMin: 55000,
    salaryMax: 65000,
    salaryCurrency: "GBP",
    salaryPeriod: "year",
    postedAt: NOW,
    firstSeenAt: NOW,
    ...overrides,
  });
}

function insights(
  overrides: Partial<JobInsightsForScoring> = {},
): JobInsightsForScoring {
  return {
    requiredSkills: ["React", "TypeScript"],
    niceToHaveSkills: [],
    minYearsRequired: null,
    seniorityHint: null,
    ...overrides,
  };
}

function assess(
  person: ScoringProfile,
  posting: Job,
  jobInsights: JobInsightsForScoring | null = insights(),
) {
  return assessJobV3(person, posting, jobInsights, NOW);
}

function badgeLabels(result: ReturnType<typeof assess>): string[] {
  const labels: string[] = [];
  for (const badge of result.badges) labels.push(badge.label);
  return labels;
}

describe("assessJobV3 gates", () => {
  it("never makes a senior+2 role a daily match for a mid-level profile", () => {
    const result = assess(
      profile(),
      job({ title: "Lead Frontend Engineer", seniority: "lead" }),
    );

    expect(result.gates).toContain("seniority");
    expect(result.dailyMatchEligible).toBe(false);
    expect(badgeLabels(result)).toContain("Above your current level");
  });

  it("warns but does not gate a role one band above", () => {
    const result = assess(
      profile(),
      job({ title: "Senior Frontend Engineer", seniority: "senior" }),
    );

    expect(result.gates).not.toContain("seniority");
    expect(badgeLabels(result)).toContain("Above your current level");
  });

  it("reads the level from the insights when the title has none", () => {
    const result = assess(
      profile(),
      job({ seniority: "unknown" }),
      insights({ seniorityHint: "lead" }),
    );

    expect(result.gates).toContain("seniority");
  });

  it("gates a job asking for more than two years over the person's", () => {
    const result = assess(profile(), job(), insights({ minYearsRequired: 7 }));

    expect(result.gates).toContain("years_asked");
  });

  it("gates pay whose maximum is below 90% of the minimum", () => {
    const result = assess(
      profile(),
      job({ salaryMin: 35000, salaryMax: 44000 }),
    );

    expect(result.gates).toContain("pay");
    expect(badgeLabels(result)).toContain("Below your pay");
  });

  it("annualises day rates at 220 days", () => {
    const result = assess(
      profile(),
      job({ salaryMin: 400, salaryMax: 450, salaryPeriod: "day" }),
    );

    expect(result.gates).not.toContain("pay");
    expect(badgeLabels(result)).toContain("Pays your minimum");
  });

  it("gates a job beyond the maximum distance and says how far", () => {
    const result = assess(
      profile(),
      job({ locationText: "Manchester, UK", jobLocationKeys: ["manchester"] }),
    );

    expect(result.gates).toContain("distance");
    expect(
      badgeLabels(result).some((label) =>
        /^Far away \(≈ \d+ miles\)$/.test(label),
      ),
    ).toBe(true);
  });

  it("marks a far job as beyond the distance when the person will not relocate", () => {
    const far = job({
      locationText: "Manchester, UK",
      jobLocationKeys: ["manchester"],
    });

    const staying = assess(profile({ willingToRelocate: false }), far);
    const moving = assess(profile({ willingToRelocate: true }), far);

    expect(staying.gates).toContain("beyond_distance");
    expect(moving.gates).not.toContain("beyond_distance");
    expect(moving.gates).toContain("distance");
  });

  it("keeps a job with no known place when the person will not relocate", () => {
    const result = assess(
      profile({ willingToRelocate: false }),
      job({ locationText: "Somewhere", jobLocationKeys: [] }),
    );

    expect(result.gates).not.toContain("beyond_distance");
  });

  it("never calls a remote UK-eligible job far away", () => {
    const result = assess(
      profile(),
      job({
        locationText: "Remote (UK)",
        locationScope: "remote_uk_eligible",
        jobLocationKeys: ["manchester"],
        workMode: "remote",
      }),
    );

    expect(result.gates).not.toContain("distance");
    expect(badgeLabels(result)).toContain("Remote (UK)");
  });

  it("gates non-UK jobs", () => {
    const result = assess(
      profile(),
      job({
        locationText: "Berlin, Germany",
        locationScope: "non_uk",
        jobLocationKeys: [],
      }),
    );

    expect(result.gates).toContain("location_scope");
  });
});

describe("assessJobV3 scoring and verdict", () => {
  it("calls a well-fitting role a strong match with positive badges", () => {
    const result = assess(profile(), job());

    expect(result.verdict).toBe("strong_match");
    expect(result.dailyMatchEligible).toBe(true);
    expect(badgeLabels(result)).toEqual(
      expect.arrayContaining([
        "Your level",
        "Pays your minimum",
        "Within 50 miles",
      ]),
    );
  });

  it("makes seniority weigh more than the title", () => {
    const sameLevelRelated = assess(
      profile(),
      job({ title: "UI Developer", seniority: "mid" }),
    );
    const aboveLevelExact = assess(
      profile(),
      job({ title: "Senior Frontend Engineer", seniority: "senior" }),
    );

    expect(sameLevelRelated.score).toBeGreaterThan(aboveLevelExact.score);
  });

  it("is at most worth a look with one warning", () => {
    const result = assess(
      profile(),
      job({ title: "Senior Frontend Engineer", seniority: "senior" }),
    );

    expect(result.verdict).not.toBe("strong_match");
  });

  it("might not be a fit with two warnings, and is then never a daily match", () => {
    const result = assess(
      profile(),
      job({
        title: "Senior Frontend Engineer",
        seniority: "senior",
        salaryMin: 40000,
        salaryMax: 48000,
      }),
    );

    expect(result.verdict).toBe("might_not_be_a_fit");
    expect(result.dailyMatchEligible).toBe(false);
  });

  it("marks a job with no published pay", () => {
    const result = assess(
      profile(),
      job({
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: null,
        salaryPeriod: null,
      }),
    );

    expect(badgeLabels(result)).toContain("Pay not listed");
  });

  it("scores nothing for distance when the work mode is not wanted", () => {
    const wanted = assess(profile(), job());
    const notWanted = assess(profile({ workModes: ["remote"] }), job());

    expect(wanted.score).toBeGreaterThan(notWanted.score);
  });

  it("names at most three missing required skills", () => {
    const result = assess(
      profile(),
      job({ postedAt: LONG_AGO, firstSeenAt: LONG_AGO }),
      insights({
        requiredSkills: ["React", "Go", "Kubernetes", "Rust", "Terraform"],
      }),
    );

    expect(badgeLabels(result)).toContain("Missing: Go, Kubernetes, Rust");
  });

  it("counts required skills the person has", () => {
    const result = assess(
      profile(),
      job(),
      insights({
        requiredSkills: ["React", "TypeScript", "CSS", "Jest", "GraphQL"],
      }),
    );

    expect(badgeLabels(result)).toContain("You have 3 of 5 required skills");
  });

  it("weighs project skills below experience and says where they come from", () => {
    const fromWork = assess(
      profile({
        experiences: [{ ...MID_FRONTEND_EXPERIENCE, skills: ["React", "Go"] }],
      }),
      job(),
      insights({ requiredSkills: ["Go"] }),
    );
    const fromProject = assess(
      profile({
        experiences: [{ ...MID_FRONTEND_EXPERIENCE, skills: ["React"] }],
        projects: [{ skills: ["Go"] }],
      }),
      job(),
      insights({ requiredSkills: ["Go"] }),
    );

    expect(fromWork.score).toBeGreaterThan(fromProject.score);
    expect(badgeLabels(fromProject)).toContain("Go: from a project");
  });

  it("never lets project skills raise the seniority band", () => {
    const juniorWithBigProjects = profile({
      experiences: [{ ...MID_FRONTEND_EXPERIENCE, startMonth: "2026-01-01" }],
      projects: [{ skills: ["React", "TypeScript", "GraphQL", "Kubernetes"] }],
    });

    const result = assess(
      juniorWithBigProjects,
      job({ title: "Senior Frontend Engineer", seniority: "senior" }),
    );

    expect(result.gates).toContain("seniority");
  });

  it("shows at most four badges and no percentages", () => {
    const result = assess(
      profile(),
      job({
        title: "Senior Frontend Engineer",
        seniority: "senior",
        salaryMin: null,
        salaryMax: null,
      }),
      insights({ requiredSkills: ["React", "Go", "Kubernetes"] }),
    );

    expect(result.badges.length).toBeLessThanOrEqual(4);
    const text = [
      ...badgeLabels(result),
      ...result.reasons,
      ...result.watchOut,
    ].join(" ");
    expect(text).not.toContain("%");
  });

  it("explains why it suits the person and what to watch out for", () => {
    const result = assess(
      profile(),
      job({ title: "Senior Frontend Engineer", seniority: "senior" }),
    );

    expect(result.reasons.length).toBeGreaterThan(0);
    expect(result.watchOut.length).toBeGreaterThan(0);
  });

  it("keeps the score between 0 and 100", () => {
    const best = assess(
      profile(),
      job(),
      insights({ niceToHaveSkills: ["CSS"] }),
    );
    const worst = assess(
      profile({ workModes: ["in_office"] }),
      job({
        title: "Lead Data Scientist",
        seniority: "lead",
        salaryMin: 20000,
        salaryMax: 25000,
        workMode: "remote",
      }),
      insights({ requiredSkills: ["Python", "R"] }),
    );

    expect(best.score).toBeLessThanOrEqual(100);
    expect(worst.score).toBeGreaterThanOrEqual(0);
  });
});

describe("assessJobV3 years for a role the person has never held", () => {
  const SENIOR_BACKEND_EXPERIENCE = {
    title: "Backend Engineer",
    startMonth: "2019-01-01",
    endMonth: null,
    isCurrent: true,
    skills: ["Go", "PostgreSQL"],
  };
  const managerSearch = profile({
    targetRoles: ["Engineering Manager"],
    experiences: [SENIOR_BACKEND_EXPERIENCE],
  });
  const seniorManagerJob = job({
    title: "Senior Engineering Manager",
    seniority: "senior",
  });

  it("counts all of the person's years instead of none", () => {
    const result = assess(managerSearch, seniorManagerJob, insights());

    expect(result.gates).not.toContain("seniority");
    expect(badgeLabels(result)).not.toContain("Above your current level");
  });

  it("says the profile has no experience in that role", () => {
    const result = assess(managerSearch, seniorManagerJob, insights());

    expect(result.watchOut).toContain(
      "No experience as Engineering Manager on your profile",
    );
  });

  it("puts the note after the job's own warnings", () => {
    const result = assess(
      managerSearch,
      job({
        title: "Senior Engineering Manager",
        seniority: "senior",
        salaryMin: 20000,
        salaryMax: 25000,
      }),
      insights(),
    );

    expect(result.watchOut.at(-1)).toBe(
      "No experience as Engineering Manager on your profile",
    );
    expect(result.watchOut.length).toBeGreaterThan(1);
  });

  it("uses only the years in the role when the person has held it", () => {
    const result = assess(
      profile({
        targetRoles: ["Frontend Engineer"],
        experiences: [
          MID_FRONTEND_EXPERIENCE,
          {
            ...SENIOR_BACKEND_EXPERIENCE,
            endMonth: "2022-12-01",
            isCurrent: false,
          },
        ],
      }),
      job({ title: "Lead Frontend Engineer", seniority: "lead" }),
      insights(),
    );

    expect(badgeLabels(result)).toContain("Above your current level");
    expect(result.watchOut.join(" ")).not.toMatch(/No experience as/);
  });

  it("adds no note for a profile with no experience at all", () => {
    const result = assess(
      profile({ targetRoles: ["Engineering Manager"], experiences: [] }),
      seniorManagerJob,
      insights(),
    );

    expect(result.watchOut.join(" ")).not.toMatch(/No experience as/);
  });
});
