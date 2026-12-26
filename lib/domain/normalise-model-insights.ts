import {
  MAX_INSIGHT_MIN_YEARS,
  MAX_INSIGHT_NICE_TO_HAVE_SKILLS,
  MAX_INSIGHT_REQUIRED_SKILLS,
  MAX_INSIGHT_REQUIREMENTS,
  MAX_INSIGHT_SECTION_ITEMS,
} from "@/lib/domain/job-insight-limits";
import type { JobSections } from "@/lib/domain/job-sections";
import { redactContactDetails } from "@/lib/embeddings/redact-contact-details";
import {
  truncateRequirement,
  type JobInsights,
  type SeniorityHint,
} from "@/lib/domain/job-insights";
import { findSkills } from "@/lib/domain/skills-dictionary";

export type ModelInsights = {
  requiredSkills: string[];
  niceToHaveSkills: string[];
  requirements: string[];
  minYearsRequired: number | null;
  seniorityHint: SeniorityHint | null;
  responsibilities: string[];
  benefits: string[];
  applicationProcess: string[];
  values: string[];
};

export type NormalisedModelInsights = JobInsights & JobSections;

const CONTROL_CHARACTERS = /\p{Cc}/gu;
const WHITESPACE = /\s+/gu;

function dictionarySkills(
  mentions: readonly string[],
  excluded: readonly string[],
  limit: number,
): string[] {
  const names: string[] = [];
  for (const mention of mentions) {
    for (const name of findSkills(mention)) {
      if (!names.includes(name) && !excluded.includes(name)) names.push(name);
    }
  }
  return names.slice(0, limit);
}

function cleanLine(line: string): string {
  return line.replace(CONTROL_CHARACTERS, " ").replace(WHITESPACE, " ").trim();
}

function cleanRequirements(requirements: readonly string[]): string[] {
  const cleaned: string[] = [];
  for (const requirement of requirements) {
    const text = cleanLine(requirement);
    if (text !== "") cleaned.push(truncateRequirement(text));
  }
  return cleaned.slice(0, MAX_INSIGHT_REQUIREMENTS);
}

function hasContactDetails(text: string): boolean {
  return redactContactDetails(text, { knownNames: [] }) !== text;
}

function cleanSection(lines: readonly string[]): string[] {
  const cleaned: string[] = [];
  const seen: string[] = [];
  for (const line of lines) {
    const text = cleanLine(line);
    const key = text.toLowerCase();
    if (text === "" || seen.includes(key) || hasContactDetails(text)) continue;
    seen.push(key);
    cleaned.push(truncateRequirement(text));
  }
  return cleaned.slice(0, MAX_INSIGHT_SECTION_ITEMS);
}

function storedYears(years: number | null): number | null {
  if (years === null || !Number.isInteger(years)) return null;
  if (years < 0 || years > MAX_INSIGHT_MIN_YEARS) return null;
  return years;
}

export function normaliseModelInsights(
  output: ModelInsights,
): NormalisedModelInsights {
  const requiredSkills = dictionarySkills(
    output.requiredSkills,
    [],
    MAX_INSIGHT_REQUIRED_SKILLS,
  );
  return {
    requiredSkills,
    niceToHaveSkills: dictionarySkills(
      output.niceToHaveSkills,
      requiredSkills,
      MAX_INSIGHT_NICE_TO_HAVE_SKILLS,
    ),
    requirements: cleanRequirements(output.requirements),
    minYearsRequired: storedYears(output.minYearsRequired),
    seniorityHint: output.seniorityHint,
    responsibilities: cleanSection(output.responsibilities),
    benefits: cleanSection(output.benefits),
    applicationProcess: cleanSection(output.applicationProcess),
    companyValues: cleanSection(output.values),
  };
}
