import { normaliseText } from "../normalise-text";
import { experienceSpan, type DatedExperience } from "../profile-years";
import { matchRoleTitle } from "../role-families";
import type {
  FeatureResult,
  JobInsightsForScoring,
  ScoringProject,
} from "./rules-v3-types";
import {
  EXPERIENCE_RECENCY,
  EXPERIENCE_TITLE_SHARES,
  FULL_EXPERIENCE_MONTHS,
  OLD_EXPERIENCE_SHARE,
  RULES_V3_WEIGHTS,
  SIMILAR_PROJECT_SHARE,
} from "./rules-v3-weights";

type TitleKind = keyof typeof EXPERIENCE_TITLE_SHARES;
export type ExperienceFit = { share: number; title: string; kind: TitleKind };

function titleKind(pastTitle: string, jobTitle: string): TitleKind | null {
  const forward = matchRoleTitle(pastTitle, jobTitle);
  if (forward.kind === "exact") return "exact";
  if (matchRoleTitle(jobTitle, pastTitle).kind === "exact") return "exact";
  return forward.kind === "family" ? "family" : null;
}

function recencyShare(monthsSinceEnded: number): number {
  for (const step of EXPERIENCE_RECENCY) {
    if (monthsSinceEnded <= step.withinMonths) return step.share;
  }
  return OLD_EXPERIENCE_SHARE;
}

function fitOf(
  experience: DatedExperience,
  jobTitle: string,
  now: Date,
): ExperienceFit | null {
  const kind = titleKind(experience.title, jobTitle);
  const span = experienceSpan(experience, now);
  if (!kind || !span) return null;
  const length = Math.min(1, span.monthsWorked / FULL_EXPERIENCE_MONTHS);
  const share =
    EXPERIENCE_TITLE_SHARES[kind] *
    recencyShare(span.monthsSinceEnded) *
    length;
  return { share, title: experience.title, kind };
}

export function experienceReason(best: ExperienceFit): string {
  if (best.kind === "exact") return `You've worked as ${best.title}`;
  return `You've worked in a related role: ${best.title}`;
}

export function bestExperience(
  experiences: readonly DatedExperience[],
  jobTitle: string,
  now: Date,
): ExperienceFit | null {
  let best: ExperienceFit | null = null;
  for (const experience of experiences) {
    const fit = fitOf(experience, jobTitle, now);
    if (fit && (!best || fit.share > best.share)) best = fit;
  }
  if (!best || best.share === 0) return null;
  return best;
}

export function experienceV3(
  experiences: readonly DatedExperience[],
  jobTitle: string,
  now: Date,
): FeatureResult {
  const best = bestExperience(experiences, jobTitle, now);
  if (!best) return { points: 0 };
  return {
    points: RULES_V3_WEIGHTS.similarExperience * best.share,
    reason: experienceReason(best),
  };
}

function listedSkills(insights: JobInsightsForScoring | null): Set<string> {
  const skills = new Set<string>();
  if (!insights) return skills;
  for (const skill of insights.requiredSkills) skills.add(normaliseText(skill));
  for (const skill of insights.niceToHaveSkills) {
    skills.add(normaliseText(skill));
  }
  return skills;
}

function coverage(project: ScoringProject, listed: Set<string>): number {
  let covered = 0;
  for (const skill of new Set(project.skills.map(normaliseText))) {
    if (listed.has(skill)) covered += 1;
  }
  return covered / listed.size;
}

export function projectsV3(
  projects: readonly ScoringProject[],
  insights: JobInsightsForScoring | null,
): FeatureResult {
  const listed = listedSkills(insights);
  if (listed.size === 0) return { points: 0 };
  let best: { share: number; name?: string } = { share: 0 };
  for (const project of projects) {
    const share = coverage(project, listed);
    if (share > best.share) best = { share, name: project.name };
  }
  if (best.share === 0) return { points: 0 };
  const points = RULES_V3_WEIGHTS.similarProjects * best.share;
  if (best.share < SIMILAR_PROJECT_SHARE || !best.name) return { points };
  return { points, reason: `Your project ${best.name} uses similar skills` };
}
