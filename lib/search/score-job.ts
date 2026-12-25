import {
  ACTIVE_RULES_SCORING_VERSION,
  RULES_V2_WEIGHTS,
} from "@/lib/config/parse-config";
import { scoreJobV2 } from "@/lib/domain/scoring/rules-v2";
import type {
  RulesScoringVersion,
  ScorableJob,
} from "@/lib/domain/scoring/scoring-types";
import type { SearchCriteria } from "./criteria";
import type { FitJob } from "./explain-fit";
import { rankJob, type Rank } from "./job-ranker";

export type { RulesScoringVersion };

export type RulesScoring = { version: RulesScoringVersion; now: Date };

const HYBRID_VERSIONS: Record<RulesScoringVersion, string> = {
  "rules-v1.1": "hybrid-v1",
  "rules-v2": "hybrid-v2",
};

export function activeRulesScoring(now: Date = new Date()): RulesScoring {
  return { version: ACTIVE_RULES_SCORING_VERSION, now };
}

export function hybridScoringVersion(version: RulesScoringVersion): string {
  return HYBRID_VERSIONS[version];
}

export function scoreJob(
  criteria: SearchCriteria,
  job: FitJob & ScorableJob,
  version: RulesScoringVersion,
  now: Date,
): Rank {
  if (version === "rules-v2") {
    return scoreJobV2(criteria, job, RULES_V2_WEIGHTS, now);
  }
  return rankJob(criteria, job);
}
