import { describe, expect, it } from "vitest";
import {
  assessJobV3,
  type JobInsightsForScoring,
  type ScoringProfile,
} from "@/lib/domain/scoring/rules-v3";
import { DAILY_MATCH_MIN_SCORE } from "@/lib/domain/scoring/rules-v3-weights";
import {
  NO_MATCH_PREFERENCES,
  type ScorableJobV3,
} from "@/lib/domain/scoring/rules-v3-types";
import { experienceV3, projectsV3 } from "@/lib/domain/scoring/v3-experience";
import { companyValuesV3, sectorV3 } from "@/lib/domain/scoring/v3-preferences";
import {
  FINTECH_SCALEUP,
  MID_FRONTEND_EXPERIENCE,
  NOW,
  scorableJob,
  scoringInsights,
  scoringProfile,
} from "./v3-test-fixtures";

function assess(
  person: ScoringProfile,
  posting: ScorableJobV3,
  insights: JobInsightsForScoring | null = scoringInsights(),
) {
  return assessJobV3(person, posting, insights, NOW);
}

function labels(result: ReturnType<typeof assess>): string[] {
  const found: string[] = [];
  for (const badge of result.badges) found.push(badge.label);
  return found;
}

function experience(overrides: Partial<typeof MID_FRONTEND_EXPERIENCE>) {
  return { ...MID_FRONTEND_EXPERIENCE, ...overrides };
}

describe("experienceV3", () => {
  it("gives full points for a recent, lasting role with the same title", () => {
    const result = experienceV3(
      [MID_FRONTEND_EXPERIENCE],
      "Frontend Engineer",
      NOW,
    );

    expect(result.points).toBe(18);
    expect(result.reason).toBe("You've worked as Frontend Engineer");
  });

  it("counts a past title that contains the job title as the same role", () => {
    const result = experienceV3(
      [experience({ title: "Senior Frontend Engineer" })],
      "Frontend Engineer",
      NOW,
    );

    expect(result.points).toBe(18);
  });

  it("gives fewer points for a related role", () => {
    const result = experienceV3(
      [experience({ title: "UI Developer" })],
      "Frontend Engineer",
      NOW,
    );

    expect(result.points).toBeCloseTo(10.8);
    expect(result.reason).toBe("You've worked in a related role: UI Developer");
  });

  it("counts older experience less", () => {
    const threeYearsAgo = experienceV3(
      [
        experience({
          startMonth: "2019-01",
          endMonth: "2023-06",
          isCurrent: false,
        }),
      ],
      "Frontend Engineer",
      NOW,
    );
    const tenYearsAgo = experienceV3(
      [
        experience({
          startMonth: "2012-01",
          endMonth: "2016-06",
          isCurrent: false,
        }),
      ],
      "Frontend Engineer",
      NOW,
    );

    expect(threeYearsAgo.points).toBeCloseTo(10.8);
    expect(tenYearsAgo.points).toBeCloseTo(5.4);
  });

  it("counts a short stint pro rata up to a year", () => {
    const result = experienceV3(
      [experience({ startMonth: "2026-06", endMonth: null })],
      "Frontend Engineer",
      NOW,
    );

    expect(result.points).toBe(9);
  });

  it("takes the best of several roles", () => {
    const result = experienceV3(
      [
        experience({ title: "Backend Engineer" }),
        experience({ title: "UI Developer" }),
      ],
      "Frontend Engineer",
      NOW,
    );

    expect(result.points).toBeCloseTo(10.8);
  });

  it("gives nothing for unrelated roles", () => {
    const result = experienceV3(
      [experience({ title: "Data Scientist" })],
      "Frontend Engineer",
      NOW,
    );

    expect(result).toEqual({ points: 0 });
  });
});

describe("projectsV3", () => {
  it("rewards a project using the job's skills and names it", () => {
    const result = projectsV3(
      [{ name: "Shop app", skills: ["React", "TypeScript"] }],
      scoringInsights(),
    );

    expect(result.points).toBe(4);
    expect(result.reason).toBe("Your project Shop app uses similar skills");
  });

  it("gives part points without a reason for a small overlap", () => {
    const result = projectsV3(
      [{ name: "Shop app", skills: ["React"] }],
      scoringInsights({ requiredSkills: ["React", "Go", "Rust", "Kafka"] }),
    );

    expect(result.points).toBeCloseTo(1);
    expect(result.reason).toBeUndefined();
  });

  it("gives nothing when the job lists no skills", () => {
    expect(projectsV3([{ name: "Shop app", skills: ["React"] }], null)).toEqual(
      { points: 0 },
    );
  });
});

describe("daily match eligibility", () => {
  it("never makes a role the person didn't ask for a daily match", () => {
    const result = assess(
      scoringProfile(),
      scorableJob({ title: "Data Engineer" }),
      scoringInsights({ niceToHaveSkills: ["CSS"] }),
    );

    expect(result.score).toBeGreaterThanOrEqual(DAILY_MATCH_MIN_SCORE);
    expect(result.dailyMatchEligible).toBe(false);
  });

  it("keeps a weak related role out of the daily matches", () => {
    const result = assess(
      scoringProfile(),
      scorableJob({
        title: "UI Developer",
        seniority: "unknown",
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: null,
        salaryPeriod: null,
        jobLocationKeys: [],
        locationText: "Somewhere",
      }),
      null,
    );

    expect(result.score).toBeLessThan(DAILY_MATCH_MIN_SCORE);
    expect(result.dailyMatchEligible).toBe(false);
  });

  it("makes a well-fitting role a daily match", () => {
    expect(assess(scoringProfile(), scorableJob()).dailyMatchEligible).toBe(
      true,
    );
  });

  it("ranks a person who has done the job above one who hasn't", () => {
    const done = assess(scoringProfile(), scorableJob());
    const notDone = assess(
      scoringProfile({
        experiences: [experience({ title: "Backend Engineer" })],
        extraSkills: ["React", "TypeScript"],
      }),
      scorableJob(),
    );

    expect(done.score).toBeGreaterThan(notDone.score);
  });
});

describe("sector preferences", () => {
  it("rules out a sector the person avoids", () => {
    const result = assess(
      scoringProfile({ unwantedSectors: ["fintech"] }),
      scorableJob({}, FINTECH_SCALEUP),
    );

    expect(result.gates).toContain("unwanted_sector");
    expect(result.dailyMatchEligible).toBe(false);
    expect(labels(result)).toContain("Sector you avoid");
  });

  it("never rules out an employer whose sector is unknown", () => {
    const result = assess(
      scoringProfile({ unwantedSectors: ["fintech"] }),
      scorableJob({}, { ...FINTECH_SCALEUP, sector: null }),
    );

    expect(result.gates).not.toContain("unwanted_sector");
  });

  it("adds points for a sector the person wants", () => {
    const wanted = assess(
      scoringProfile({ desiredSectors: ["fintech"], experiences: [] }),
      scorableJob({}, FINTECH_SCALEUP),
    );
    const neutral = assess(
      scoringProfile({ experiences: [] }),
      scorableJob({}, FINTECH_SCALEUP),
    );

    expect(wanted.score - neutral.score).toBe(3);
    expect(
      sectorV3(
        { ...NO_MATCH_PREFERENCES, desiredSectors: ["fintech"] },
        FINTECH_SCALEUP,
      ).reason,
    ).toBe("In a sector you like: Fintech");
  });
});

describe("company preferences", () => {
  const lean = scoringProfile({ experiences: [] });

  it("adds points for a preferred company size", () => {
    const preferred = assess(
      { ...lean, companySizes: ["scaleup"] },
      scorableJob({}, FINTECH_SCALEUP),
    );
    const neutral = assess(lean, scorableJob({}, FINTECH_SCALEUP));

    expect(preferred.score - neutral.score).toBe(2);
  });

  it("adds points for shared values and names them", () => {
    const result = assess(
      { ...lean, companyValues: ["learning", "sustainability"] },
      scorableJob(),
      scoringInsights({ benefits: ["£1,000 learning budget"] }),
    );
    const neutral = assess(lean, scorableJob());

    expect(result.score - neutral.score).toBeGreaterThan(0);
    expect(
      companyValuesV3(
        { ...NO_MATCH_PREFERENCES, companyValues: ["learning"] },
        scoringInsights({ companyValues: ["We love learning"] }),
      ).reason,
    ).toBe("Shares your values: Learning and development");
  });

  it("marks a licensed sponsor for someone who needs a visa", () => {
    const result = assess(
      scoringProfile({ needsVisaSponsorship: true }),
      scorableJob({}, FINTECH_SCALEUP),
    );

    expect(labels(result)).toContain("Licensed sponsor");
  });

  it("warns when sponsorship is not confirmed", () => {
    const result = assess(
      { ...lean, needsVisaSponsorship: true },
      scorableJob({}, { ...FINTECH_SCALEUP, visaSponsorListed: null }),
    );

    expect(result.watchOut).toContain("Visa sponsorship not confirmed");
    expect(result.gates).toEqual([]);
  });

  it("warns about a contract role when the person wants permanent work", () => {
    const result = assess(
      { ...lean, employmentTypes: ["permanent"] },
      scorableJob({ employmentType: "contract" }),
    );

    expect(labels(result)).toContain("Contract role");
    expect(result.watchOut).toContain("This is a contract role");
  });

  it("adds points for the wanted employment type and ignores unknown ones", () => {
    const wanted = assess(
      { ...lean, employmentTypes: ["permanent"] },
      scorableJob({ employmentType: "permanent" }),
    );
    const unknown = assess(
      { ...lean, employmentTypes: ["permanent"] },
      scorableJob({ employmentType: "unknown" }),
    );

    expect(wanted.score - unknown.score).toBe(2);
    expect(unknown.watchOut.join(" ")).not.toMatch(/contract role/);
  });
});
