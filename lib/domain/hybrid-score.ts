import { MAX_SCORE, MIN_SCORE } from "./score-range";

export type HybridWeights = {
  rules: number;
  searchSimilarity: number;
  profileSimilarity: number;
};

export type HybridScoreInput = {
  rulesScore: number;
  searchSimilarity: number | null;
  profileSimilarity: number | null;
};

export type ScoreBreakdown = {
  rules: number;
  searchSimilarity: number | null;
  profileSimilarity: number | null;
  weights: HybridWeights;
};

const MIN_SIMILARITY = 0;
const MAX_SIMILARITY = 1;
const SIMILARITY_TO_SCORE = MAX_SCORE;

function clampSimilarity(similarity: number | null): number | null {
  if (similarity === null) return null;
  return Math.max(MIN_SIMILARITY, Math.min(similarity, MAX_SIMILARITY));
}

function toScale(similarity: number | null): number | null {
  if (similarity === null) return null;
  return Math.round(similarity * SIMILARITY_TO_SCORE);
}

function effectiveWeights(
  weights: HybridWeights,
  available: { searchSimilarity: boolean; profileSimilarity: boolean },
): HybridWeights {
  const used = {
    rules: weights.rules,
    searchSimilarity: available.searchSimilarity ? weights.searchSimilarity : 0,
    profileSimilarity: available.profileSimilarity
      ? weights.profileSimilarity
      : 0,
  };
  const total = used.rules + used.searchSimilarity + used.profileSimilarity;
  return {
    rules: used.rules / total,
    searchSimilarity: used.searchSimilarity / total,
    profileSimilarity: used.profileSimilarity / total,
  };
}

export function combineHybridScore(
  input: HybridScoreInput,
  weights: HybridWeights,
): { score: number; breakdown: ScoreBreakdown } {
  const searchSimilarity = clampSimilarity(input.searchSimilarity);
  const profileSimilarity = clampSimilarity(input.profileSimilarity);
  const used = effectiveWeights(weights, {
    searchSimilarity: searchSimilarity !== null,
    profileSimilarity: profileSimilarity !== null,
  });

  const weighted =
    used.rules * input.rulesScore +
    used.searchSimilarity * (searchSimilarity ?? 0) * SIMILARITY_TO_SCORE +
    used.profileSimilarity * (profileSimilarity ?? 0) * SIMILARITY_TO_SCORE;

  return {
    score: Math.max(MIN_SCORE, Math.min(Math.round(weighted), MAX_SCORE)),
    breakdown: {
      rules: input.rulesScore,
      searchSimilarity: toScale(searchSimilarity),
      profileSimilarity: toScale(profileSimilarity),
      weights: used,
    },
  };
}
