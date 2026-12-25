import {
  MAX_ROLE_LENGTH,
  MAX_ROLES,
  MAX_SKILL_LENGTH,
  MAX_SKILLS,
  MAX_YEARS_EXPERIENCE,
} from "@/lib/search/criteria";
import { redactContactDetails } from "@/lib/embeddings/redact-contact-details";
import { classifyLocation } from "./classify-location";
import {
  MAX_EXPERIENCE_COMPANY_LENGTH,
  MAX_EXPERIENCE_DESCRIPTION_LENGTH,
  MAX_EXPERIENCE_SKILLS,
  MAX_EXPERIENCE_TITLE_LENGTH,
  MAX_PROFILE_EXPERIENCES,
  MAX_PROFILE_PROJECTS,
  MAX_PROFILE_SKILL_LENGTH,
  MAX_PROJECT_DESCRIPTION_LENGTH,
  MAX_PROJECT_NAME_LENGTH,
  MAX_PROJECT_SKILLS,
} from "./profile-limits";
import { UK_LOCATION_KEYS, type UkLocationKey } from "./uk-locations";

export type CvWorkMode = "remote" | "hybrid" | "in-office";

export type CvExtractionExperience = {
  title: string;
  company: string | null;
  startMonth: string | null;
  endMonth: string | null;
  isCurrent: boolean;
  description: string | null;
  skills: string[];
};

export type CvExtractionProject = {
  name: string;
  description: string | null;
  skills: string[];
};

export type CvExtractionInput = {
  roles: { title: string; yearsExperience: number | null }[];
  skills: string[];
  locationHint: string | null;
  workModeHint: CvWorkMode | null;
  experiences?: CvExtractionExperience[];
  projects?: CvExtractionProject[];
};

export type CvSuggestedExperience = {
  title: string;
  company: string | null;
  startMonth: string | null;
  endMonth: string | null;
  current: boolean;
  description: string;
  skills: string[];
};

export type CvSuggestedProject = {
  name: string;
  description: string;
  skills: string[];
};

export type CvSuggestedRole = { title: string; yearsExperience?: number };

export type CvSuggestion = {
  roles: CvSuggestedRole[];
  skills: string[];
  experiences: CvSuggestedExperience[];
  projects: CvSuggestedProject[];
  location?: UkLocationKey;
  workMode?: CvWorkMode;
};

const NUL_CHARACTERS = /\u0000/g;
const WHITESPACE_RUN = /\s+/g;
const MIN_YEARS_EXPERIENCE = 0;
const PLACEHOLDER_VALUES = new Set(["null", "none", "n/a", "undefined"]);
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function cleanValue(value: string, maxLength: number): string | null {
  const cleaned = value
    .replace(NUL_CHARACTERS, "")
    .replace(WHITESPACE_RUN, " ")
    .trim();
  if (cleaned === "" || cleaned.length > maxLength) return null;
  if (PLACEHOLDER_VALUES.has(cleaned.toLowerCase())) return null;
  if (redactContactDetails(cleaned, { knownNames: [] }) !== cleaned) {
    return null;
  }
  return cleaned;
}

function cleanDescription(value: string | null, maxLength: number): string {
  if (value === null) return "";
  return cleanValue(value.slice(0, maxLength), maxLength) ?? "";
}

function cleanSkills(skills: string[], limit: number): string[] {
  return uniqueValues(
    skills,
    (skill) => cleanValue(skill, MAX_PROFILE_SKILL_LENGTH),
    limit,
  ).map(({ value }) => value);
}

function validMonth(value: string | null): string | null {
  return value !== null && MONTH_PATTERN.test(value) ? value : null;
}

function experienceMonths(experience: CvExtractionExperience) {
  const startMonth = validMonth(experience.startMonth);
  const endMonth = experience.isCurrent
    ? null
    : validMonth(experience.endMonth);
  if (startMonth !== null && endMonth !== null && endMonth < startMonth) {
    return { startMonth, endMonth: null };
  }
  return { startMonth, endMonth };
}

function normaliseExperiences(
  experiences: CvExtractionExperience[],
): CvSuggestedExperience[] {
  const kept: CvSuggestedExperience[] = [];
  for (const experience of experiences) {
    if (kept.length === MAX_PROFILE_EXPERIENCES) break;
    const title = cleanValue(experience.title, MAX_EXPERIENCE_TITLE_LENGTH);
    if (title === null) continue;
    kept.push({
      title,
      company:
        experience.company === null
          ? null
          : cleanValue(experience.company, MAX_EXPERIENCE_COMPANY_LENGTH),
      ...experienceMonths(experience),
      current: experience.isCurrent,
      description: cleanDescription(
        experience.description,
        MAX_EXPERIENCE_DESCRIPTION_LENGTH,
      ),
      skills: cleanSkills(experience.skills, MAX_EXPERIENCE_SKILLS),
    });
  }
  return kept;
}

function normaliseProjects(
  projects: CvExtractionProject[],
): CvSuggestedProject[] {
  const kept: CvSuggestedProject[] = [];
  for (const project of projects) {
    if (kept.length === MAX_PROFILE_PROJECTS) break;
    const name = cleanValue(project.name, MAX_PROJECT_NAME_LENGTH);
    if (name === null) continue;
    kept.push({
      name,
      description: cleanDescription(
        project.description,
        MAX_PROJECT_DESCRIPTION_LENGTH,
      ),
      skills: cleanSkills(project.skills, MAX_PROJECT_SKILLS),
    });
  }
  return kept;
}

function clampYears(years: number | null): number | undefined {
  if (years === null || !Number.isFinite(years)) return undefined;
  return Math.min(
    MAX_YEARS_EXPERIENCE,
    Math.max(MIN_YEARS_EXPERIENCE, Math.round(years)),
  );
}

function uniqueValues<T>(
  items: T[],
  valueOf: (item: T) => string | null,
  limit: number,
): { value: string; item: T }[] {
  const seen = new Set<string>();
  const kept: { value: string; item: T }[] = [];
  for (const item of items) {
    if (kept.length === limit) break;
    const value = valueOf(item);
    if (value === null || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    kept.push({ value, item });
  }
  return kept;
}

function asLocationKey(text: string): UkLocationKey | undefined {
  const candidate = text.trim().toLowerCase().replace(WHITESPACE_RUN, "-");
  return UK_LOCATION_KEYS.find((key) => key === candidate);
}

function locationFrom(hint: string | null): UkLocationKey | undefined {
  if (hint === null) return undefined;
  const direct = asLocationKey(hint);
  if (direct) return direct;

  const { scope, places } = classifyLocation(hint);
  if (scope !== "uk") return undefined;
  if (places.length === 0) return "uk";
  return places.length === 1 ? asLocationKey(places[0]) : undefined;
}

export function normaliseCvSuggestion(
  extraction: CvExtractionInput,
): CvSuggestion {
  const roles = uniqueValues(
    extraction.roles,
    (role) => cleanValue(role.title, MAX_ROLE_LENGTH),
    MAX_ROLES,
  ).map(({ value, item }) => {
    const years = clampYears(item.yearsExperience);
    return years === undefined
      ? { title: value }
      : { title: value, yearsExperience: years };
  });
  const skills = uniqueValues(
    extraction.skills,
    (skill) => cleanValue(skill, MAX_SKILL_LENGTH),
    MAX_SKILLS,
  ).map(({ value }) => value);

  const suggestion: CvSuggestion = {
    roles,
    skills,
    experiences: normaliseExperiences(extraction.experiences ?? []),
    projects: normaliseProjects(extraction.projects ?? []),
  };
  const location = locationFrom(extraction.locationHint);
  if (location) suggestion.location = location;
  if (extraction.workModeHint) suggestion.workMode = extraction.workModeHint;
  return suggestion;
}
