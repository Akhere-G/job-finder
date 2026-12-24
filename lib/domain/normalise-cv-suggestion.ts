import {
  MAX_ROLE_LENGTH,
  MAX_ROLES,
  MAX_SKILL_LENGTH,
  MAX_SKILLS,
  MAX_YEARS_EXPERIENCE,
} from "@/lib/search/criteria";
import { redactContactDetails } from "@/lib/embeddings/redact-contact-details";
import { classifyLocation } from "./classify-location";
import { UK_LOCATION_KEYS, type UkLocationKey } from "./uk-locations";

export type CvWorkMode = "remote" | "hybrid" | "in-office";

export type CvExtractionInput = {
  roles: { title: string; yearsExperience: number | null }[];
  skills: string[];
  locationHint: string | null;
  workModeHint: CvWorkMode | null;
};

export type CvSuggestedRole = { title: string; yearsExperience?: number };

export type CvSuggestion = {
  roles: CvSuggestedRole[];
  skills: string[];
  location?: UkLocationKey;
  workMode?: CvWorkMode;
};

const NUL_CHARACTERS = /\u0000/g;
const WHITESPACE_RUN = /\s+/g;
const MIN_YEARS_EXPERIENCE = 0;
const PLACEHOLDER_VALUES = new Set(["null", "none", "n/a", "undefined"]);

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

  const suggestion: CvSuggestion = { roles, skills };
  const location = locationFrom(extraction.locationHint);
  if (location) suggestion.location = location;
  if (extraction.workModeHint) suggestion.workMode = extraction.workModeHint;
  return suggestion;
}
