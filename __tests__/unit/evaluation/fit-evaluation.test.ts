import { describe, expect, it } from "vitest";
import { createHashingEmbedder } from "@/lib/evaluation/hashing-embedder";
import {
  evaluateFit,
  measureRankings,
  type EvaluationJob,
  type EvaluationProfile,
} from "@/lib/evaluation/fit-evaluation";
import { buildFitEvaluationSet } from "@/lib/evaluation/fit-evaluation-set";
import { NO_MATCH_PREFERENCES } from "@/lib/domain/scoring/rules-v3-types";
import { DAILY_MATCH_HYBRID_WEIGHTS } from "@/lib/matching/daily-match-limits";

const NOW = new Date("2026-12-25T09:00:00Z");
const MAX_UNSTATED_LEVEL_LEAKS_PER_PROFILE = 1;
const ABOVE_LEVEL_TOLERANCE = 0.01;

function evaluationJob(
  id: string,
  band: number,
  salaryMax: number | null,
): EvaluationJob {
  return {
    id,
    track: "frontend",
    band,
    levelStated: true,
    text: id,
    job: {
      id,
      title: "Frontend Engineer",
      seniority: "unknown",
      locationScope: "remote_uk_eligible",
      locationPlaces: [],
      locationText: "Remote, UK",
      workMode: "remote",
      salaryMin: salaryMax,
      salaryMax,
      salaryCurrency: salaryMax === null ? null : "GBP",
      salaryPeriod: salaryMax === null ? null : "year",
      description: null,
      postedAt: NOW,
      firstSeenAt: NOW,
      jobLocationKeys: [],
      employmentType: "unknown",
      employer: null,
    },
    insights: null,
  };
}

const MID_PROFILE: EvaluationProfile = {
  id: "frontend-3",
  track: "frontend",
  years: 3,
  text: "Frontend Engineer",
  profile: {
    targetRoles: ["Frontend Engineer"],
    minimumPay: 50000,
    payCurrency: "GBP",
    payPeriod: "year",
    homeTownKey: null,
    maxDistanceMiles: null,
    willingToRelocate: true,
    workModes: [],
    experiences: [],
    projects: [],
    extraSkills: [],
    ...NO_MATCH_PREFERENCES,
  },
};

describe("measureRankings", () => {
  it("counts only roles two or more bands above the person as a seniority leak", () => {
    const jobs = [
      evaluationJob("same", 2, 60000),
      evaluationJob("one-above", 3, 70000),
      evaluationJob("two-above", 4, 90000),
      evaluationJob("low-pay", 2, 40000),
    ];

    const metrics = measureRankings(
      [
        {
          profile: MID_PROFILE,
          rankedJobIds: ["same", "one-above", "two-above", "low-pay"],
        },
      ],
      jobs,
    );

    expect(metrics.seniorityLeak).toBe(0.25);
    expect(metrics.statedLevelLeak).toBe(0.25);
    expect(metrics.aboveLevelShare).toBe(0.5);
    expect(metrics.payLeak).toBe(0.25);
    expect(metrics.precisionAt10).toBe(0.1);
  });
});

describe("evaluateFit", () => {
  it("keeps rules v3 and the shipped daily match weights at their level", async () => {
    const set = buildFitEvaluationSet(NOW);
    const report = await evaluateFit({
      set,
      embedder: createHashingEmbedder(),
      now: NOW,
      profileSimilarityWeights: [DAILY_MATCH_HYBRID_WEIGHTS.profileSimilarity],
    });
    const [shipped] = report.hybrid;

    expect(set.profiles).toHaveLength(30);
    expect(report.rules.statedLevelLeak).toBe(0);
    expect(
      report.rules.seniorityLeak * report.rules.meanResults,
    ).toBeLessThanOrEqual(MAX_UNSTATED_LEVEL_LEAKS_PER_PROFILE);
    expect(report.rules.payLeak).toBe(0);
    expect(shipped.metrics.statedLevelLeak).toBe(0);
    expect(shipped.metrics.seniorityLeak).toBeLessThanOrEqual(
      report.rules.seniorityLeak,
    );
    expect(shipped.metrics.aboveLevelShare).toBeLessThanOrEqual(
      report.rules.aboveLevelShare + ABOVE_LEVEL_TOLERANCE,
    );
    expect(shipped.metrics.precisionAt10).toBeGreaterThanOrEqual(
      report.rules.precisionAt10,
    );
  });

  it("ranks skills held only through projects below skills used at work", async () => {
    const report = await evaluateFit({
      set: buildFitEvaluationSet(NOW),
      embedder: createHashingEmbedder(),
      now: NOW,
      profileSimilarityWeights: [],
    });

    expect(report.projectOnly.meanScoreChange).toBeLessThan(0);
  });
});
