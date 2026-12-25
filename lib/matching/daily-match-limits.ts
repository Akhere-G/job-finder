import type { HybridWeights } from "@/lib/domain/hybrid-score";
import { RULES_V3_VERSION } from "@/lib/domain/scoring/rules-v3-weights";

export const DAILY_MATCH_LIMIT = 20;
export const DAILY_MATCH_LEASE_MS = 60 * 1000;
export const DAILY_MATCH_RULES_VERSION = RULES_V3_VERSION;
export const DAILY_MATCH_HYBRID_VERSION = "hybrid-v3.1";

export const DAILY_MATCH_HYBRID_WEIGHTS: HybridWeights = {
  rules: 0.95,
  searchSimilarity: 0,
  profileSimilarity: 0.05,
};
