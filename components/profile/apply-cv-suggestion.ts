import type { TokenValue } from "@/components/search/TokenInput";
import type {
  CvSuggestedExperience,
  CvSuggestedProject,
  CvSuggestion,
} from "@/lib/domain/normalise-cv-suggestion";
import {
  MAX_PROFILE_EXPERIENCES,
  MAX_PROFILE_EXTRA_SKILLS,
  MAX_PROFILE_PROJECTS,
  MAX_TARGET_ROLES,
} from "@/lib/domain/profile-limits";
import {
  splitMonth,
  type ExperienceValues,
  type ProfileValues,
  type ProjectValues,
} from "./profile-form-values";

function key(value: string): string {
  return value.trim().toLocaleLowerCase("en-GB");
}

function tokens(values: string[]): TokenValue {
  return { tokens: values, draft: "" };
}

function mergeTokens(
  current: TokenValue,
  additions: readonly string[],
  limit: number,
  taken: Set<string> = new Set(),
): TokenValue {
  const merged = [...current.tokens];
  const seen = new Set(taken);
  for (const token of merged) seen.add(key(token));
  for (const addition of additions) {
    if (merged.length >= limit) break;
    if (seen.has(key(addition))) continue;
    seen.add(key(addition));
    merged.push(addition);
  }
  return { ...current, tokens: merged };
}

function toExperienceValues(
  experience: CvSuggestedExperience,
): ExperienceValues {
  const start = splitMonth(experience.startMonth);
  const end = splitMonth(experience.current ? null : experience.endMonth);
  return {
    title: experience.title,
    company: experience.company ?? "",
    description: experience.description,
    startMonth: start.month,
    startYear: start.year,
    isCurrent: experience.current,
    endMonth: end.month,
    endYear: end.year,
    skills: tokens(experience.skills),
  };
}

function toProjectValues(project: CvSuggestedProject): ProjectValues {
  return { ...project, skills: tokens(project.skills) };
}

function experienceKey(title: string, company: string | null): string {
  return `${key(title)}|${key(company ?? "")}`;
}

function mergeExperiences(
  current: ExperienceValues[],
  suggested: CvSuggestedExperience[],
): ExperienceValues[] {
  const merged = [...current];
  const seen = new Set<string>();
  for (const experience of current) {
    seen.add(experienceKey(experience.title, experience.company));
  }
  for (const experience of suggested) {
    if (merged.length >= MAX_PROFILE_EXPERIENCES) break;
    const entryKey = experienceKey(experience.title, experience.company);
    if (seen.has(entryKey)) continue;
    seen.add(entryKey);
    merged.push(toExperienceValues(experience));
  }
  return merged;
}

function mergeProjects(
  current: ProjectValues[],
  suggested: CvSuggestedProject[],
): ProjectValues[] {
  const merged = [...current];
  const seen = new Set<string>();
  for (const project of current) seen.add(key(project.name));
  for (const project of suggested) {
    if (merged.length >= MAX_PROFILE_PROJECTS) break;
    if (seen.has(key(project.name))) continue;
    seen.add(key(project.name));
    merged.push(toProjectValues(project));
  }
  return merged;
}

function entrySkills(
  experiences: ExperienceValues[],
  projects: ProjectValues[],
): Set<string> {
  const skills = new Set<string>();
  for (const entry of [...experiences, ...projects]) {
    for (const skill of entry.skills.tokens) skills.add(key(skill));
  }
  return skills;
}

function suggestedSkills(suggestion: CvSuggestion): string[] {
  const skills = [...suggestion.skills];
  for (const entry of [...suggestion.experiences, ...suggestion.projects]) {
    skills.push(...entry.skills);
  }
  return skills;
}

export function applyCvSuggestion(
  values: ProfileValues,
  suggestion: CvSuggestion,
): ProfileValues {
  const roleTitles: string[] = [];
  for (const role of suggestion.roles) roleTitles.push(role.title);
  const experiences = mergeExperiences(
    values.experiences,
    suggestion.experiences,
  );
  const projects = mergeProjects(values.projects, suggestion.projects);
  return {
    ...values,
    targetRoles: mergeTokens(values.targetRoles, roleTitles, MAX_TARGET_ROLES),
    experiences,
    projects,
    extraSkills: mergeTokens(
      values.extraSkills,
      suggestedSkills(suggestion),
      MAX_PROFILE_EXTRA_SKILLS,
      entrySkills(experiences, projects),
    ),
  };
}
