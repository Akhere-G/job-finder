import {
  combineHybridScore,
  type HybridWeights,
  type ScoreBreakdown,
} from "@/lib/domain/hybrid-score";
import type { SearchCriteria } from "@/lib/search/criteria";
import { MAX_REASONS, type Rank } from "@/lib/search/job-ranker";
import {
  activeRulesScoring,
  scoreJob,
  type RulesScoring,
} from "@/lib/search/score-job";
import type { HybridCandidate } from "./find-hybrid-candidates";

export const SIMILAR_TO_SEARCH_THRESHOLD = 0.7;
export const SIMILAR_TO_SEARCH_REASON = "Similar to your search";

type HybridRanked = {
  job: HybridCandidate["job"];
  rank: Rank;
  scoreBreakdown: ScoreBreakdown;
};

function withSimilarityReason(
  reasons: string[],
  searchSimilarity: number | null,
): string[] {
  if (searchSimilarity === null) return reasons;
  if (searchSimilarity < SIMILAR_TO_SEARCH_THRESHOLD) return reasons;
  return [...reasons.slice(0, MAX_REASONS - 1), SIMILAR_TO_SEARCH_REASON];
}

export function rankHybridCandidates(
  criteria: SearchCriteria,
  candidates: readonly HybridCandidate[],
  weights: HybridWeights,
  { version, now }: RulesScoring = activeRulesScoring(),
): HybridRanked[] {
  const ranked: HybridRanked[] = [];
  for (const { job, searchSimilarity, profileSimilarity } of candidates) {
    const rulesRank = scoreJob(criteria, job, version, now);
    const { score, breakdown } = combineHybridScore(
      {
        rulesScore: rulesRank.score,
        searchSimilarity,
        profileSimilarity,
      },
      weights,
    );
    ranked.push({
      job,
      rank: {
        ...rulesRank,
        score,
        reasons: withSimilarityReason(rulesRank.reasons, searchSimilarity),
      },
      scoreBreakdown: breakdown,
    });
  }
  return ranked;
}
