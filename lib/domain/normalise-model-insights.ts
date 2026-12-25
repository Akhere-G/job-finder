import {
  MAX_INSIGHT_MIN_YEARS,
  MAX_INSIGHT_NICE_TO_HAVE_SKILLS,
  MAX_INSIGHT_REQUIRED_SKILLS,
  MAX_INSIGHT_REQUIREMENTS,
} from "@/lib/domain/job-insight-limits";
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
};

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

function cleanRequirements(requirements: readonly string[]): string[] {
  const cleaned: string[] = [];
  for (const requirement of requirements) {
    const text = requirement
      .replace(CONTROL_CHARACTERS, " ")
      .replace(WHITESPACE, " ")
      .trim();
    if (text !== "") cleaned.push(truncateRequirement(text));
  }
  return cleaned.slice(0, MAX_INSIGHT_REQUIREMENTS);
}

function storedYears(years: number | null): number | null {
  if (years === null || !Number.isInteger(years)) return null;
  if (years < 0 || years > MAX_INSIGHT_MIN_YEARS) return null;
  return years;
}

export function normaliseModelInsights(output: ModelInsights): JobInsights {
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
  };
}
