import { describe, expect, it } from "vitest";
import type { ScoringProfile } from "@/lib/domain/scoring/rules-v3";
import { NO_MATCH_PREFERENCES } from "@/lib/domain/scoring/rules-v3-types";
import type { DailyCandidate } from "@/lib/matching/find-daily-candidates";
import { rankDailyCandidates } from "@/lib/matching/rank-daily-candidates";
import { jobFixture } from "../search/search-test-fixtures";

const NOW = new Date("2026-12-25T09:00:00Z");
const LIMIT = 20;

const PROFILE: ScoringProfile = {
  targetRoles: ["Frontend Engineer"],
  minimumPay: null,
  payCurrency: null,
  payPeriod: null,
  homeTownKey: null,
  maxDistanceMiles: null,
  willingToRelocate: true,
  workModes: [],
  experiences: [
    {
      title: "Frontend Engineer",
      startMonth: "2023-01-01",
      endMonth: null,
      isCurrent: true,
      skills: ["React"],
    },
  ],
  projects: [],
  extraSkills: [],
  ...NO_MATCH_PREFERENCES,
};

function candidate(
  id: string,
  title: string,
  seniority: "mid" | "senior" | "lead",
  profileSimilarity: number | null,
): DailyCandidate {
  return {
    job: {
      ...jobFixture({ id, title, seniority, postedAt: NOW, firstSeenAt: NOW }),
      jobLocationKeys: [],
      employer: null,
    },
    insights: {
      requiredSkills: ["React"],
      niceToHaveSkills: [],
      minYearsRequired: null,
      seniorityHint: null,
      companyValues: [],
      benefits: [],
    },
    profileSimilarity,
  };
}

describe("rankDailyCandidates", () => {
  it("leaves out jobs that cannot be daily matches", () => {
    const ranked = rankDailyCandidates(
      PROFILE,
      [candidate("lead", "Lead Frontend Engineer", "lead", 1)],
      NOW,
      LIMIT,
    );

    expect(ranked).toEqual([]);
  });

  it("never lets similarity make a role above the person's level a daily match", () => {
    const ranked = rankDailyCandidates(
      PROFILE,
      [
        candidate("senior", "Senior Frontend Engineer", "senior", 1),
        candidate("mid", "Frontend Engineer", "mid", 0),
      ],
      NOW,
      LIMIT,
    );

    expect(ranked.map((match) => match.jobId)).toEqual(["mid"]);
  });
});
