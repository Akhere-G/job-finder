import { MAX_SCORE, MIN_SCORE } from "@/lib/domain/score-range";
import type { SearchCriteria } from "./criteria";
import { assessFit, MAX_REASONS, type FitJob } from "./explain-fit";

export { MAX_REASONS, normaliseText } from "./explain-fit";

const MISSING_INFORMATION_PENALTY = 10;

export type Rank = {
  score: number;
  fitSummary: string;
  reasons: string[];
  missingInformation: string[];
};

export function rankJob(criteria: SearchCriteria, job: FitJob): Rank {
  const { fitSummary, rows } = assessFit(criteria, job);
  const reasons: string[] = [];
  const missingInformation: string[] = [];
  let score = 0;

  for (const row of rows) {
    score += row.weight;
    if (row.weight > 0) reasons.push(row.detail);
    if (row.verdict === "not_stated") missingInformation.push(row.detail);
  }

  score -= missingInformation.length * MISSING_INFORMATION_PENALTY;
  return {
    score: Math.max(MIN_SCORE, Math.min(score, MAX_SCORE)),
    fitSummary,
    reasons: reasons.slice(0, MAX_REASONS),
    missingInformation,
  };
}
