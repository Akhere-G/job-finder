import { infoBadge, positiveBadge, skillSourceBadge } from "./v3-badges";
import { normaliseText } from "../normalise-text";
import type {
  FeatureResult,
  JobInsightsForScoring,
  RankedBadge,
  ScoringProfile,
} from "./rules-v3-types";
import {
  MAX_MISSING_SKILLS_NAMED,
  RULES_V3_WEIGHTS,
  SKILL_COVERAGE_BADGE_SHARE,
  SKILL_SOURCE_WEIGHTS,
} from "./rules-v3-weights";

type SkillSource = keyof typeof SKILL_SOURCE_WEIGHTS;
type KnownSkill = { source: SkillSource; weight: number };
type SkillProfile = Pick<
  ScoringProfile,
  "experiences" | "projects" | "extraSkills"
>;

function remember(
  known: Map<string, KnownSkill>,
  skills: readonly string[],
  source: SkillSource,
): void {
  const weight = SKILL_SOURCE_WEIGHTS[source];
  for (const skill of skills) {
    const key = normaliseText(skill);
    const current = known.get(key);
    if (!current || current.weight < weight) known.set(key, { source, weight });
  }
}

export function knownSkills(profile: SkillProfile): Map<string, KnownSkill> {
  const known = new Map<string, KnownSkill>();
  for (const experience of profile.experiences) {
    remember(known, experience.skills, "experience");
  }
  remember(known, profile.extraSkills, "extra");
  for (const project of profile.projects) {
    remember(known, project.skills, "project");
  }
  return known;
}

function weightedShare(
  skills: readonly string[],
  known: Map<string, KnownSkill>,
): number {
  let total = 0;
  for (const skill of skills) {
    total += known.get(normaliseText(skill))?.weight ?? 0;
  }
  return total / skills.length;
}

function requiredBadges(
  required: readonly string[],
  known: Map<string, KnownSkill>,
): RankedBadge[] {
  const missing: string[] = [];
  const fromProject: string[] = [];
  for (const skill of required) {
    const found = known.get(normaliseText(skill));
    if (!found) missing.push(skill);
    else if (found.source === "project") fromProject.push(skill);
  }
  const badges: RankedBadge[] = [];
  const had = required.length - missing.length;
  if (had / required.length >= SKILL_COVERAGE_BADGE_SHARE) {
    badges.push(
      positiveBadge(`You have ${had} of ${required.length} required skills`),
    );
  }
  for (const skill of fromProject) {
    badges.push(skillSourceBadge(`${skill}: from a project`));
  }
  if (missing.length) {
    const named = missing.slice(0, MAX_MISSING_SKILLS_NAMED).join(", ");
    badges.push(infoBadge(`Missing: ${named}`));
  }
  return badges;
}

export function skillsV3(
  profile: SkillProfile,
  insights: JobInsightsForScoring | null,
): FeatureResult {
  const required = insights?.requiredSkills ?? [];
  const niceToHave = insights?.niceToHaveSkills ?? [];
  const known = knownSkills(profile);
  let points = required.length
    ? RULES_V3_WEIGHTS.requiredSkills * weightedShare(required, known)
    : RULES_V3_WEIGHTS.requiredSkillsUnknown;
  if (niceToHave.length) {
    points +=
      RULES_V3_WEIGHTS.niceToHaveSkills * weightedShare(niceToHave, known);
  }
  if (!required.length) return { points };
  return {
    points,
    badges: requiredBadges(required, known),
    reason:
      weightedShare(required, known) >= SKILL_COVERAGE_BADGE_SHARE
        ? "You have most of the required skills"
        : undefined,
  };
}
