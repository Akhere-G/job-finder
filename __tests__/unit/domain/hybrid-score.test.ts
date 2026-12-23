import { describe, expect, it } from "vitest";
import { combineHybridScore } from "@/lib/domain/hybrid-score";

const WEIGHTS = { rules: 0.6, searchSimilarity: 0.25, profileSimilarity: 0.15 };
const WEIGHT_PRECISION = 10;
const SIMILARITY_STEPS = [null, -0.5, 0, 0.3, 0.75, 1, 1.6];
const RULES_SCORE_STEPS = [0, 1, 37, 50, 99, 100];

function sumOfWeights(weights: {
  rules: number;
  searchSimilarity: number;
  profileSimilarity: number;
}): number {
  return weights.rules + weights.searchSimilarity + weights.profileSimilarity;
}

describe("combineHybridScore", () => {
  it("weights the rules score and both similarities when all are present", () => {
    const { score, breakdown } = combineHybridScore(
      { rulesScore: 80, searchSimilarity: 0.6, profileSimilarity: 0.2 },
      WEIGHTS,
    );

    expect(score).toBe(66);
    expect(breakdown).toMatchObject({
      rules: 80,
      searchSimilarity: 60,
      profileSimilarity: 20,
    });
    expect(breakdown.weights.rules).toBeCloseTo(0.6, WEIGHT_PRECISION);
    expect(breakdown.weights.searchSimilarity).toBeCloseTo(
      0.25,
      WEIGHT_PRECISION,
    );
    expect(breakdown.weights.profileSimilarity).toBeCloseTo(
      0.15,
      WEIGHT_PRECISION,
    );
  });

  it("spreads a missing profile similarity weight over the other factors", () => {
    const { score, breakdown } = combineHybridScore(
      { rulesScore: 80, searchSimilarity: 0.6, profileSimilarity: null },
      WEIGHTS,
    );

    expect(score).toBe(74);
    expect(breakdown.profileSimilarity).toBeNull();
    expect(breakdown.weights.profileSimilarity).toBe(0);
    expect(breakdown.weights.rules).toBeCloseTo(0.6 / 0.85, WEIGHT_PRECISION);
    expect(breakdown.weights.searchSimilarity).toBeCloseTo(
      0.25 / 0.85,
      WEIGHT_PRECISION,
    );
  });

  it("spreads a missing search similarity weight over the other factors", () => {
    const { score, breakdown } = combineHybridScore(
      { rulesScore: 80, searchSimilarity: null, profileSimilarity: 0.5 },
      WEIGHTS,
    );

    expect(score).toBe(74);
    expect(breakdown.searchSimilarity).toBeNull();
    expect(breakdown.weights.searchSimilarity).toBe(0);
    expect(breakdown.weights.rules).toBeCloseTo(0.8, WEIGHT_PRECISION);
    expect(breakdown.weights.profileSimilarity).toBeCloseTo(
      0.2,
      WEIGHT_PRECISION,
    );
  });

  it("uses the rules score alone when both similarities are missing", () => {
    const { score, breakdown } = combineHybridScore(
      { rulesScore: 57, searchSimilarity: null, profileSimilarity: null },
      WEIGHTS,
    );

    expect(score).toBe(57);
    expect(breakdown).toEqual({
      rules: 57,
      searchSimilarity: null,
      profileSimilarity: null,
      weights: { rules: 1, searchSimilarity: 0, profileSimilarity: 0 },
    });
  });

  it("clamps negative similarities to 0 and similarities above 1 to 1", () => {
    const { score, breakdown } = combineHybridScore(
      { rulesScore: 50, searchSimilarity: -0.4, profileSimilarity: 1.7 },
      WEIGHTS,
    );

    expect(score).toBe(45);
    expect(breakdown.searchSimilarity).toBe(0);
    expect(breakdown.profileSimilarity).toBe(100);
  });

  it("uses the weights it is given", () => {
    const { score } = combineHybridScore(
      { rulesScore: 40, searchSimilarity: 0.8, profileSimilarity: 0.1 },
      { rules: 0.5, searchSimilarity: 0.5, profileSimilarity: 0 },
    );

    expect(score).toBe(60);
  });

  it("returns the same result for the same input", () => {
    const input = {
      rulesScore: 63,
      searchSimilarity: 0.4321,
      profileSimilarity: 0.8765,
    };

    expect(combineHybridScore(input, WEIGHTS)).toEqual(
      combineHybridScore(input, WEIGHTS),
    );
  });

  it("always gives a whole score from 0 to 100 and effective weights that sum to 1", () => {
    for (const rulesScore of RULES_SCORE_STEPS) {
      for (const searchSimilarity of SIMILARITY_STEPS) {
        for (const profileSimilarity of SIMILARITY_STEPS) {
          const { score, breakdown } = combineHybridScore(
            { rulesScore, searchSimilarity, profileSimilarity },
            WEIGHTS,
          );

          expect(Number.isInteger(score)).toBe(true);
          expect(score).toBeGreaterThanOrEqual(0);
          expect(score).toBeLessThanOrEqual(100);
          expect(sumOfWeights(breakdown.weights)).toBeCloseTo(
            1,
            WEIGHT_PRECISION,
          );
        }
      }
    }
  });
});
