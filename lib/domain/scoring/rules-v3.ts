import { classifySeniority } from "../classify-seniority";
import { roleYears, totalYears } from "../profile-years";
import { matchRoleTitle } from "../role-families";
import { MAX_SCORE, MIN_SCORE } from "../score-range";
import type {
  FeatureResult,
  JobAssessment,
  JobInsightsForScoring,
  RankedBadge,
  MatchGate,
  MatchVerdict,
  ScorableJobV3,
  ScoringProfile,
} from "./rules-v3-types";
import {
  MAX_REASONS,
  RECENT_DAYS,
  RULES_V3_WEIGHTS,
  STRONG_MATCH_SCORE,
  WORTH_A_LOOK_SCORE,
} from "./rules-v3-weights";
import { pickBadges, warningBadge } from "./v3-badges";
import { payV3 } from "./v3-pay";
import { placeV3 } from "./v3-place";
import { jobSeniority, seniorityV3, yearsAskedV3 } from "./v3-seniority";
import { skillsV3 } from "./v3-skills";

export type { JobAssessment, JobInsightsForScoring, ScoringProfile };

const DAY_MS = 24 * 60 * 60 * 1000;
const MIGHT_NOT_BE_A_FIT = warningBadge("Might not be a fit");
const MAX_WARNINGS_FOR_A_LOOK = 1;

type RoleMatch = { role: string | null; points: number; reason?: string };

function matchRole(
  targetRoles: readonly string[],
  jobTitle: string,
): RoleMatch {
  let family: RoleMatch | null = null;
  for (const role of targetRoles) {
    const match = matchRoleTitle(role, jobTitle);
    if (match.kind === "exact") {
      return {
        role,
        points: RULES_V3_WEIGHTS.exactTitle,
        reason: `Title matches ${role}`,
      };
    }
    if (match.kind === "family" && !family) {
      family = {
        role,
        points: RULES_V3_WEIGHTS.familyTitle,
        reason: `Related ${match.family.label} role`,
      };
    }
  }
  return family ?? { role: null, points: 0 };
}

function recencyV3(
  job: Pick<ScorableJobV3, "postedAt" | "firstSeenAt">,
  now: Date,
): FeatureResult {
  const listedAt = job.postedAt ?? job.firstSeenAt;
  const ageDays = (now.getTime() - listedAt.getTime()) / DAY_MS;
  if (ageDays > RECENT_DAYS) return { points: 0 };
  return {
    points: RULES_V3_WEIGHTS.recentWeek,
    reason: "Posted in the last week",
  };
}

function verdictOf(score: number, warnings: number): MatchVerdict {
  if (score < WORTH_A_LOOK_SCORE || warnings > MAX_WARNINGS_FOR_A_LOOK) {
    return "might_not_be_a_fit";
  }
  if (score >= STRONG_MATCH_SCORE && warnings === 0) return "strong_match";
  return "worth_a_look";
}

function countWarnings(badges: readonly RankedBadge[]): number {
  let warnings = 0;
  for (const badge of badges) if (badge.tone === "red") warnings += 1;
  return warnings;
}

function strongestReasons(features: readonly FeatureResult[]): string[] {
  const withReasons: FeatureResult[] = [];
  for (const feature of features) if (feature.reason) withReasons.push(feature);
  withReasons.sort((a, b) => b.points - a.points);
  const reasons: string[] = [];
  for (const feature of withReasons.slice(0, MAX_REASONS)) {
    if (feature.reason) reasons.push(feature.reason);
  }
  return reasons;
}

export function assessJobV3(
  profile: ScoringProfile,
  job: ScorableJobV3,
  insights: JobInsightsForScoring | null,
  now: Date,
): JobAssessment {
  const role = matchRole(profile.targetRoles, job.title);
  const years = role.role
    ? roleYears(profile.experiences, role.role, now)
    : totalYears(profile.experiences, now);
  const seniority = jobSeniority(
    job.seniority === "unknown" ? classifySeniority(job.title) : job.seniority,
    insights?.seniorityHint ?? null,
  );
  const features: FeatureResult[] = [
    seniorityV3(years, seniority),
    { points: role.points, reason: role.reason },
    yearsAskedV3(years, insights?.minYearsRequired ?? null),
    skillsV3(profile, insights),
    payV3(profile, job),
    placeV3(profile, job),
    recencyV3(job, now),
  ];

  let total = 0;
  const badges: RankedBadge[] = [];
  const watchOut: string[] = [];
  const gates: MatchGate[] = [];
  for (const feature of features) {
    total += feature.points;
    badges.push(...(feature.badges ?? []));
    if (feature.watchOut) watchOut.push(feature.watchOut);
    if (feature.gate) gates.push(feature.gate);
  }

  const score = Math.round(Math.max(MIN_SCORE, Math.min(total, MAX_SCORE)));
  const verdict = verdictOf(score, countWarnings(badges));
  const shown =
    verdict === "might_not_be_a_fit" ? [MIGHT_NOT_BE_A_FIT, ...badges] : badges;
  return {
    score,
    verdict,
    badges: pickBadges(shown),
    reasons: strongestReasons(features),
    watchOut,
    gates,
    dailyMatchEligible: gates.length === 0 && verdict !== "might_not_be_a_fit",
  };
}
