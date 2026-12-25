import { classifySeniority } from "../classify-seniority";
import { normaliseText } from "../normalise-text";
import { roleYears, totalYears } from "../profile-years";
import type {
  FeatureResult,
  JobInsightsForScoring,
  ScorableJobV3,
  ScoringProfile,
} from "./rules-v3-types";
import { payV3 } from "./v3-pay";
import { placeV3 } from "./v3-place";
import { matchRole, type RoleMatch } from "./v3-role";
import { jobSeniority, seniorityV3, yearsAskedV3 } from "./v3-seniority";
import { knownSkills } from "./v3-skills";

export const FIT_V3_CRITERIA = [
  "level",
  "role",
  "pay",
  "distance",
  "required_skills",
  "nice_to_have",
] as const;

export type FitV3Criterion = (typeof FIT_V3_CRITERIA)[number];
export type FitV3Verdict =
  "matches" | "partial" | "doesnt_match" | "not_stated";
export type FitV3Row = {
  criterion: FitV3Criterion;
  verdict: FitV3Verdict;
  detail: string;
};
export type SkillSplit = {
  have: string[];
  fromProject: string[];
  missing: string[];
};
export type FitV3 = {
  rows: FitV3Row[];
  required: SkillSplit;
  niceToHave: SkillSplit;
};

type Fallback = { verdict: FitV3Verdict; detail: string };

function fromFeature(
  criterion: FitV3Criterion,
  feature: FeatureResult,
  fallback: Fallback,
): FitV3Row {
  if (feature.watchOut) {
    return { criterion, verdict: "doesnt_match", detail: feature.watchOut };
  }
  if (feature.reason) {
    return { criterion, verdict: "matches", detail: feature.reason };
  }
  return { criterion, ...fallback };
}

function levelRow(
  years: number,
  job: ScorableJobV3,
  insights: JobInsightsForScoring | null,
): FitV3Row {
  const seniority = jobSeniority(
    job.seniority === "unknown" ? classifySeniority(job.title) : job.seniority,
    insights?.seniorityHint ?? null,
  );
  const asked = yearsAskedV3(years, insights?.minYearsRequired ?? null);
  if (asked.watchOut) {
    return {
      criterion: "level",
      verdict: "doesnt_match",
      detail: asked.watchOut,
    };
  }
  if (seniority === "unknown") {
    return {
      criterion: "level",
      verdict: "not_stated",
      detail: "The listing doesn't say what level it is",
    };
  }
  return fromFeature("level", seniorityV3(years, seniority), {
    verdict: "partial",
    detail: "Pitched below your current level",
  });
}

function roleRow(role: RoleMatch): FitV3Row {
  if (role.kind === "exact" && role.role) {
    return {
      criterion: "role",
      verdict: "matches",
      detail: `${role.role} is one of your target roles`,
    };
  }
  if (role.kind === "family" && role.reason) {
    return { criterion: "role", verdict: "partial", detail: role.reason };
  }
  return {
    criterion: "role",
    verdict: "doesnt_match",
    detail: "Not one of your target roles",
  };
}

function payRow(profile: ScoringProfile, job: ScorableJobV3): FitV3Row {
  const listed = (job.salaryMax ?? job.salaryMin) !== null;
  return fromFeature("pay", payV3(profile, job), {
    verdict: "not_stated",
    detail: !listed
      ? "Pay not listed"
      : profile.minimumPay === null
        ? "Add a minimum pay to your Profile to compare"
        : "Pay can't be compared with your minimum",
  });
}

function distanceRow(profile: ScoringProfile, job: ScorableJobV3): FitV3Row {
  return fromFeature("distance", placeV3(profile, job), {
    verdict: "not_stated",
    detail:
      profile.homeTownKey === null || profile.maxDistanceMiles === null
        ? "Add a home town and distance to your Profile to compare"
        : "Distance unknown",
  });
}

function splitSkills(
  skills: readonly string[],
  profile: ScoringProfile,
): SkillSplit {
  const known = knownSkills(profile);
  const split: SkillSplit = { have: [], fromProject: [], missing: [] };
  for (const skill of skills) {
    const found = known.get(normaliseText(skill));
    if (!found) split.missing.push(skill);
    else if (found.source === "project") split.fromProject.push(skill);
    else split.have.push(skill);
  }
  return split;
}

function skillsDetail(split: SkillSplit, total: number): string {
  const had = [...split.have];
  for (const skill of split.fromProject) had.push(`${skill} (from a project)`);
  const parts = [
    had.length
      ? `You have ${had.length} of ${total}: ${had.join(", ")}.`
      : `You have none of the ${total}.`,
  ];
  if (split.missing.length) parts.push(`Missing: ${split.missing.join(", ")}.`);
  return parts.join(" ");
}

function skillsRow(
  criterion: "required_skills" | "nice_to_have",
  skills: readonly string[],
  split: SkillSplit,
): FitV3Row {
  if (skills.length === 0) {
    return { criterion, verdict: "not_stated", detail: "None listed" };
  }
  const had = skills.length - split.missing.length;
  const verdict: FitV3Verdict =
    split.missing.length === 0
      ? "matches"
      : had === 0 && criterion === "required_skills"
        ? "doesnt_match"
        : "partial";
  return { criterion, verdict, detail: skillsDetail(split, skills.length) };
}

export function explainFitV3(
  profile: ScoringProfile,
  job: ScorableJobV3,
  insights: JobInsightsForScoring | null,
  now: Date,
): FitV3 {
  const role = matchRole(profile.targetRoles, job.title);
  const years = role.role
    ? roleYears(profile.experiences, role.role, now)
    : totalYears(profile.experiences, now);
  const requiredSkills = insights?.requiredSkills ?? [];
  const niceToHaveSkills = insights?.niceToHaveSkills ?? [];
  const required = splitSkills(requiredSkills, profile);
  const niceToHave = splitSkills(niceToHaveSkills, profile);
  return {
    rows: [
      levelRow(years, job, insights),
      roleRow(role),
      payRow(profile, job),
      distanceRow(profile, job),
      skillsRow("required_skills", requiredSkills, required),
      skillsRow("nice_to_have", niceToHaveSkills, niceToHave),
    ],
    required,
    niceToHave,
  };
}
