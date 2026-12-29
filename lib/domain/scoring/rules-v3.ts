import { classifySeniority } from "../classify-seniority";
import { yearsForRole } from "../profile-years";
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
  DAILY_MATCH_MIN_SCORE,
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
import { matchRole } from "./v3-role";
import { skillsV3 } from "./v3-skills";
import { experienceV3, projectsV3 } from "./v3-experience";
import {
  companySizeV3,
  companyValuesV3,
  employmentTypeV3,
  sectorV3,
  visaV3,
} from "./v3-preferences";

export type { JobAssessment, JobInsightsForScoring, ScoringProfile };

const DAY_MS = 24 * 60 * 60 * 1000;
const MIGHT_NOT_BE_A_FIT = warningBadge("Might not be a fit");
const MAX_WARNINGS_FOR_A_LOOK = 1;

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

function roleNeverHeldNote(
  role: string | null,
  roleNeverHeld: boolean,
): FeatureResult {
  if (!role || !roleNeverHeld) return { points: 0 };
  return { points: 0, watchOut: `No experience as ${role} on your profile` };
}

export function assessJobV3(
  profile: ScoringProfile,
  job: ScorableJobV3,
  insights: JobInsightsForScoring | null,
  now: Date,
): JobAssessment {
  const role = matchRole(profile.targetRoles, job.title);
  const { years, roleNeverHeld } = yearsForRole(
    profile.experiences,
    role.role,
    now,
  );
  const seniority = jobSeniority(
    job.seniority === "unknown" ? classifySeniority(job.title) : job.seniority,
    insights?.seniorityHint ?? null,
  );
  const features: FeatureResult[] = [
    seniorityV3(years, seniority),
    { points: role.points, reason: role.reason },
    yearsAskedV3(years, insights?.minYearsRequired ?? null),
    experienceV3(profile.experiences, job.title, now),
    projectsV3(profile.projects, insights),
    skillsV3(profile, insights),
    payV3(profile, job),
    placeV3(profile, job),
    recencyV3(job, now),
    sectorV3(profile, job.employer),
    companySizeV3(profile, job.employer),
    companyValuesV3(profile, insights),
    visaV3(profile, job.employer),
    employmentTypeV3(profile, job.employmentType),
    roleNeverHeldNote(role.role, roleNeverHeld),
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
    dailyMatchEligible:
      gates.length === 0 &&
      role.kind !== "none" &&
      score >= DAILY_MATCH_MIN_SCORE &&
      verdict !== "might_not_be_a_fit",
  };
}
