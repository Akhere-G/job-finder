import {
  combineHybridScore,
  type HybridWeights,
} from "@/lib/domain/hybrid-score";
import {
  assessJobV3,
  type JobAssessment,
  type ScoringProfile,
} from "@/lib/domain/scoring/rules-v3";
import { DAILY_MATCH_HYBRID_WEIGHTS } from "./daily-match-limits";
import type { DailyCandidate } from "./find-daily-candidates";

export type RankedDailyMatch = {
  jobId: string;
  score: number;
  assessment: JobAssessment;
};

export function rankDailyCandidates(
  profile: ScoringProfile,
  candidates: readonly DailyCandidate[],
  now: Date,
  limit: number,
  weights: HybridWeights = DAILY_MATCH_HYBRID_WEIGHTS,
): RankedDailyMatch[] {
  const ranked: RankedDailyMatch[] = [];
  for (const candidate of candidates) {
    const assessment = assessJobV3(
      profile,
      candidate.job,
      candidate.insights,
      now,
    );
    if (!assessment.dailyMatchEligible) continue;
    const { score } = combineHybridScore(
      {
        rulesScore: assessment.score,
        searchSimilarity: null,
        profileSimilarity: candidate.profileSimilarity,
      },
      weights,
    );
    ranked.push({ jobId: candidate.job.id, score, assessment });
  }
  ranked.sort((a, b) => b.score - a.score || a.jobId.localeCompare(b.jobId));
  return ranked.slice(0, Math.max(0, limit));
}
