import type { HybridWeights } from "@/lib/domain/hybrid-score";
import {
  assessJobV3,
  type ScoringProfile,
} from "@/lib/domain/scoring/rules-v3";
import { PAY_GATE_SHARE } from "@/lib/domain/scoring/rules-v3-weights";
import { userBandIndex } from "@/lib/domain/scoring/seniority-fit";
import type { Embedder } from "@/lib/embeddings/bedrock-embedder";
import { DAILY_MATCH_LIMIT } from "@/lib/matching/daily-match-limits";
import type { DailyCandidate } from "@/lib/matching/find-daily-candidates";
import { rankDailyCandidates } from "@/lib/matching/rank-daily-candidates";
import type {
  EvaluationJob,
  EvaluationProfile,
  FitEvaluationSet,
} from "./fit-evaluation-set";
import { precisionAtK } from "./ranking-metrics";

export type { EvaluationJob, EvaluationProfile, FitEvaluationSet };

export type FitMetrics = {
  seniorityLeak: number;
  seniorityLeakTop10: number;
  statedLevelLeak: number;
  aboveLevelShare: number;
  payLeak: number;
  precisionAt10: number;
  meanResults: number;
};

export type ProfileRanking = {
  profile: EvaluationProfile;
  rankedJobIds: readonly string[];
};

export type FitEvaluationReport = {
  profiles: number;
  jobs: number;
  rules: FitMetrics;
  hybrid: { profileSimilarity: number; metrics: FitMetrics }[];
  projectOnly: { rules: FitMetrics; meanScoreChange: number };
};

export type FitEvaluationInput = {
  set: FitEvaluationSet;
  embedder: Embedder;
  now: Date;
  profileSimilarityWeights: readonly number[];
};

const LEAK_BANDS_ABOVE = 2;
const PRECISION_DEPTH = 10;
const RELEVANT = 1;
const NOT_RELEVANT = 0;
const LEVELS_BELOW_STILL_RELEVANT = 1;

function bandsAbove(profile: EvaluationProfile, job: EvaluationJob): number {
  return job.band - userBandIndex(profile.years);
}

function payBelowMinimum(
  profile: EvaluationProfile,
  job: EvaluationJob,
  share: number,
): boolean {
  const top = job.job.salaryMax ?? job.job.salaryMin;
  const minimum = profile.profile.minimumPay;
  if (top === null || minimum === null) return false;
  return top < minimum * share;
}

export function isRelevant(
  profile: EvaluationProfile,
  job: EvaluationJob,
): boolean {
  const gap = bandsAbove(profile, job);
  return (
    job.track === profile.track &&
    gap <= 0 &&
    gap >= -LEVELS_BELOW_STILL_RELEVANT &&
    !payBelowMinimum(profile, job, PAY_GATE_SHARE)
  );
}

function share(count: number, total: number): number {
  return total === 0 ? 0 : count / total;
}

export function measureRankings(
  rankings: readonly ProfileRanking[],
  jobs: readonly EvaluationJob[],
): FitMetrics {
  const byId = new Map<string, EvaluationJob>();
  for (const job of jobs) byId.set(job.id, job);

  let shown = 0;
  let leaked = 0;
  let underPaid = 0;
  let shownTop = 0;
  let aboveLevel = 0;
  let leakedTop = 0;
  let stated = 0;
  let leakedStated = 0;
  let precisionTotal = 0;
  for (const { profile, rankedJobIds } of rankings) {
    const top = rankedJobIds.slice(0, DAILY_MATCH_LIMIT);
    const labels = new Map<string, number>();
    for (const [index, jobId] of top.entries()) {
      const job = byId.get(jobId);
      if (!job) continue;
      shown += 1;
      const gap = bandsAbove(profile, job);
      if (gap >= LEAK_BANDS_ABOVE) leaked += 1;
      if (job.levelStated) {
        stated += 1;
        if (gap >= LEAK_BANDS_ABOVE) leakedStated += 1;
      }
      if (payBelowMinimum(profile, job, PAY_GATE_SHARE)) underPaid += 1;
      if (index < PRECISION_DEPTH) {
        shownTop += 1;
        if (gap > 0) aboveLevel += 1;
        if (gap >= LEAK_BANDS_ABOVE) leakedTop += 1;
      }
      labels.set(jobId, isRelevant(profile, job) ? RELEVANT : NOT_RELEVANT);
    }
    precisionTotal += precisionAtK(rankedJobIds, labels, PRECISION_DEPTH);
  }
  return {
    seniorityLeak: share(leaked, shown),
    seniorityLeakTop10: share(leakedTop, shownTop),
    statedLevelLeak: share(leakedStated, stated),
    aboveLevelShare: share(aboveLevel, shownTop),
    payLeak: share(underPaid, shown),
    precisionAt10: share(precisionTotal, rankings.length),
    meanResults: share(shown, rankings.length),
  };
}

function dot(left: readonly number[], right: readonly number[]): number {
  let total = 0;
  for (let index = 0; index < left.length; index++) {
    total += left[index] * right[index];
  }
  return total;
}

async function similarities(
  set: FitEvaluationSet,
  embedder: Embedder,
): Promise<Map<string, number>> {
  const profileVectors = await embedder.embed(
    set.profiles.map((profile) => profile.text),
  );
  const jobVectors = await embedder.embed(set.jobs.map((job) => job.text));
  const result = new Map<string, number>();
  for (const [profileIndex, profile] of set.profiles.entries()) {
    for (const [jobIndex, job] of set.jobs.entries()) {
      result.set(
        `${profile.id}/${job.id}`,
        dot(profileVectors[profileIndex], jobVectors[jobIndex]),
      );
    }
  }
  return result;
}

function hybridWeights(profileSimilarity: number): HybridWeights {
  return {
    rules: 1 - profileSimilarity,
    searchSimilarity: 0,
    profileSimilarity,
  };
}

function rankAll(
  set: FitEvaluationSet,
  profiles: readonly EvaluationProfile[],
  now: Date,
  similarity: Map<string, number> | null,
  weights: HybridWeights,
): ProfileRanking[] {
  const rankings: ProfileRanking[] = [];
  for (const profile of profiles) {
    const candidates: DailyCandidate[] = [];
    for (const job of set.jobs) {
      candidates.push({
        job: job.job,
        insights: job.insights,
        profileSimilarity: similarity?.get(`${profile.id}/${job.id}`) ?? null,
      });
    }
    const ranked = rankDailyCandidates(
      profile.profile,
      candidates,
      now,
      DAILY_MATCH_LIMIT,
      weights,
    );
    rankings.push({
      profile,
      rankedJobIds: ranked.map((match) => match.jobId),
    });
  }
  return rankings;
}

function withSkillsOnlyFromProjects(profile: ScoringProfile): ScoringProfile {
  const projects: { skills: readonly string[] }[] = [];
  for (const experience of profile.experiences) {
    projects.push({ skills: experience.skills });
  }
  const experiences = profile.experiences.map((experience) => ({
    ...experience,
    skills: [],
  }));
  return { ...profile, experiences, projects };
}

function projectOnlyProfiles(
  profiles: readonly EvaluationProfile[],
): EvaluationProfile[] {
  return profiles.map((profile) => ({
    ...profile,
    profile: withSkillsOnlyFromProjects(profile.profile),
  }));
}

function meanScoreChange(
  set: FitEvaluationSet,
  variants: readonly EvaluationProfile[],
  now: Date,
): number {
  let total = 0;
  let count = 0;
  for (const [index, original] of set.profiles.entries()) {
    for (const job of set.jobs) {
      if (!isRelevant(original, job)) continue;
      const before = assessJobV3(original.profile, job.job, job.insights, now);
      const after = assessJobV3(
        variants[index].profile,
        job.job,
        job.insights,
        now,
      );
      total += after.score - before.score;
      count += 1;
    }
  }
  return share(total, count);
}

export async function evaluateFit({
  set,
  embedder,
  now,
  profileSimilarityWeights,
}: FitEvaluationInput): Promise<FitEvaluationReport> {
  const rulesOnly = hybridWeights(0);
  const similarity = await similarities(set, embedder);
  const hybrid: FitEvaluationReport["hybrid"] = [];
  for (const profileSimilarity of profileSimilarityWeights) {
    const rankings = rankAll(
      set,
      set.profiles,
      now,
      similarity,
      hybridWeights(profileSimilarity),
    );
    hybrid.push({
      profileSimilarity,
      metrics: measureRankings(rankings, set.jobs),
    });
  }
  const variants = projectOnlyProfiles(set.profiles);
  return {
    profiles: set.profiles.length,
    jobs: set.jobs.length,
    rules: measureRankings(
      rankAll(set, set.profiles, now, null, rulesOnly),
      set.jobs,
    ),
    hybrid,
    projectOnly: {
      rules: measureRankings(
        rankAll(set, variants, now, null, rulesOnly),
        set.jobs,
      ),
      meanScoreChange: meanScoreChange(set, variants, now),
    },
  };
}
