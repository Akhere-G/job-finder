import {
  MAX_INSIGHT_MIN_YEARS,
  MAX_INSIGHT_NICE_TO_HAVE_SKILLS,
  MAX_INSIGHT_REQUIRED_SKILLS,
  MAX_INSIGHT_REQUIREMENTS,
  MAX_INSIGHT_SECTION_ITEMS,
} from "@/lib/domain/job-insight-limits";
import { namesCompanyValue } from "@/lib/domain/company-values";
import { namesHiringStep } from "@/lib/domain/hiring-steps";
import type { JobSections } from "@/lib/domain/job-sections";
import { redactContactDetails } from "@/lib/embeddings/redact-contact-details";
import {
  MAX_INSIGHT_REQUIREMENT_LENGTH,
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

function hasContactDetails(text: string): boolean {
  return redactContactDetails(text, { knownNames: [] }) !== text;
}

function takeLines(
  lines: readonly string[],
  seen: string[],
  limit: number,
  dropContactDetails: boolean,
): string[] {
  const taken: string[] = [];
  for (const line of lines) {
    if (taken.length === limit) break;
    const text = cleanLine(line);
    const key = text.toLowerCase();
    if (text === "" || seen.includes(key)) continue;
    if (dropContactDetails && hasContactDetails(text)) continue;
    seen.push(key);
    taken.push(truncateRequirement(text));
  }
  return taken;
}

function isHiringStepLine(line: string): boolean {
  const text = cleanLine(line);
  return text.length <= MAX_INSIGHT_REQUIREMENT_LENGTH && namesHiringStep(text);
}

function isValueLine(line: string): boolean {
  return namesCompanyValue(cleanLine(line));
}

function cleanSection(lines: readonly string[], seen: string[]): string[] {
  return takeLines(lines, seen, MAX_INSIGHT_SECTION_ITEMS, true);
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
  const seen: string[] = [];
  const responsibilities = cleanSection(output.responsibilities, seen);
  const requirements = takeLines(
    output.requirements,
    seen,
    MAX_INSIGHT_REQUIREMENTS,
    false,
  );
  return {
    requiredSkills,
    niceToHaveSkills: dictionarySkills(
      output.niceToHaveSkills,
      requiredSkills,
      MAX_INSIGHT_NICE_TO_HAVE_SKILLS,
    ),
    requirements,
    minYearsRequired: storedYears(output.minYearsRequired),
    seniorityHint: output.seniorityHint,
    responsibilities,
    benefits: cleanSection(output.benefits, seen),
    applicationProcess: cleanSection(
      output.applicationProcess.filter(isHiringStepLine),
      seen,
    ),
    companyValues: cleanSection(output.values.filter(isValueLine), seen),
  };
}
