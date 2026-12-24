import type { JobWithoutEmbedding } from "@/db/job-schema";
import { escapeRegExp } from "@/lib/domain/escape-regexp";
import { normaliseText } from "@/lib/domain/normalise-text";
import { MAX_SCORE, MIN_SCORE } from "@/lib/domain/score-range";
import { matchesUkLocation } from "@/lib/domain/uk-locations";
import { toDatabaseWorkMode } from "@/lib/domain/work-mode";
import type { SearchCriteria, SearchRole } from "./criteria";

const ROLE_WEIGHT = 30;
const LOCATION_WEIGHT = 20;
const PARTIAL_LOCATION_WEIGHT = 10;
const WORK_MODE_WEIGHT = 10;
const EXPERIENCE_WEIGHT = 10;
const LEVEL_WEIGHT = 10;
const SALARY_WEIGHT = 10;
const SKILL_WEIGHT = 5;
const MAX_SKILL_WEIGHT = 20;
const MISSING_INFORMATION_PENALTY = 10;
export const MAX_REASONS = 3;
const NO_MAX_EXPERIENCE = Number.POSITIVE_INFINITY;

const EXPERIENCE_BY_SENIORITY = {
  intern: [0, 1],
  junior: [0, 2],
  mid: [2, 5],
  senior: [5, 8],
  lead: [8, NO_MAX_EXPERIENCE],
} as const;

const listFormat = new Intl.ListFormat("en-GB");

export type Rank = {
  score: number;
  fitSummary: string;
  reasons: string[];
  missingInformation: string[];
};

function containsPhrase(text: string, phrase: string): boolean {
  const escaped = escapeRegExp(phrase);
  return new RegExp(
    `(?<![\\p{L}\\p{N}+#])${escaped}(?![\\p{L}\\p{N}+#])`,
    "u",
  ).test(text);
}

function matchingSkills(
  description: string,
  skills: readonly string[],
): string[] {
  const matches = new Map<string, string>();
  for (const skill of skills) {
    const phrase = normaliseText(skill);
    if (!matches.has(phrase) && containsPhrase(description, phrase)) {
      matches.set(phrase, skill);
    }
  }
  return [...matches.values()];
}

function matchedRole(
  title: string,
  roles: readonly SearchRole[],
): SearchRole | undefined {
  let best: { role: SearchRole; length: number } | undefined;
  for (const role of roles) {
    const phrase = normaliseText(role.title);
    if (best && phrase.length <= best.length) continue;
    if (containsPhrase(title, phrase)) best = { role, length: phrase.length };
  }
  return best?.role;
}

function experienceMatches(
  years: number,
  seniority: keyof typeof EXPERIENCE_BY_SENIORITY,
): boolean {
  const [min, max] = EXPERIENCE_BY_SENIORITY[seniority];
  return years >= min && years <= max;
}

function locationMatch(
  criteria: SearchCriteria,
  job: JobWithoutEmbedding,
): { weight: number; reason: string } | undefined {
  if (job.locationScope === "remote_uk_eligible") {
    return {
      weight: PARTIAL_LOCATION_WEIGHT,
      reason: /\bemea\b/i.test(job.locationText ?? "")
        ? "Remote (EMEA) — check UK eligibility"
        : "Remote region listed — check UK eligibility",
    };
  }
  if (job.locationScope !== "uk") return;

  if (criteria.location === "uk") {
    return { weight: LOCATION_WEIGHT, reason: "Listed location is in the UK" };
  }
  const matchingPlace = job.locationPlaces.find((place) =>
    matchesUkLocation(place, criteria.location),
  );
  if (matchingPlace) {
    return {
      weight: LOCATION_WEIGHT,
      reason: `Listed location includes ${matchingPlace}`,
    };
  }

  const acceptsRemote =
    criteria.workMode === "remote" || criteria.workMode === "unspecified";
  if (acceptsRemote && job.workMode === "remote") {
    return {
      weight: LOCATION_WEIGHT,
      reason: "Remote role with a UK location",
    };
  }
  if (acceptsRemote || criteria.workMode === "hybrid") {
    return {
      weight: PARTIAL_LOCATION_WEIGHT,
      reason: "UK location listed. Check whether it suits you.",
    };
  }
}

function missingSalary(
  criteria: SearchCriteria,
  job: JobWithoutEmbedding,
): string | undefined {
  if (job.salaryMin === null && job.salaryMax === null) {
    return "Salary not listed";
  }
  if (criteria.minSalary === undefined) return;

  if (
    job.salaryCurrency !== criteria.salaryCurrency ||
    job.salaryPeriod !== criteria.salaryPeriod
  ) {
    return "Salary not comparable in your chosen currency and period";
  }
  if (job.salaryMin === null) return "Salary minimum not listed";
}

export function rankJob(
  criteria: SearchCriteria,
  job: JobWithoutEmbedding,
): Rank {
  const reasons: string[] = [];
  const missingInformation: string[] = [];
  const confirmedMatches: string[] = [];
  let score = 0;

  function addMatch(weight: number, reason: string, criterion?: string) {
    score += weight;
    reasons.push(reason);
    if (criterion) confirmedMatches.push(criterion);
  }

  const role = matchedRole(normaliseText(job.title), criteria.roles);
  if (role) addMatch(ROLE_WEIGHT, `Title matches ${role.title}`, "role");

  const location = locationMatch(criteria, job);
  if (job.locationScope === "unknown") {
    missingInformation.push("Job location unknown");
  }
  if (location) {
    const criterion =
      location.weight === LOCATION_WEIGHT ? "location" : undefined;
    addMatch(location.weight, location.reason, criterion);
  }

  if (job.workMode === "unspecified") {
    missingInformation.push("Work mode not listed");
  } else if (job.workMode === toDatabaseWorkMode(criteria.workMode)) {
    addMatch(WORK_MODE_WEIGHT, "Matches your preferred work mode", "work mode");
  }

  if (criteria.seniority && job.seniority === criteria.seniority) {
    addMatch(LEVEL_WEIGHT, "Title seniority matches your level", "level");
  }

  if (job.seniority === "unknown") {
    missingInformation.push("Job seniority unknown");
  } else if (
    role?.yearsExperience !== undefined &&
    experienceMatches(role.yearsExperience, job.seniority)
  ) {
    addMatch(
      EXPERIENCE_WEIGHT,
      "Title seniority aligns with your years of experience",
      "experience",
    );
  }

  const salaryInformation = missingSalary(criteria, job);
  if (salaryInformation) {
    missingInformation.push(salaryInformation);
  } else if (
    criteria.minSalary !== undefined &&
    job.salaryMin !== null &&
    job.salaryMin >= criteria.minSalary
  ) {
    addMatch(SALARY_WEIGHT, "Listed salary meets your minimum", "salary");
  }

  if (!job.description?.trim()) {
    missingInformation.push("Job description not listed");
  } else if (criteria.skills?.length) {
    const skills = matchingSkills(
      normaliseText(job.description),
      criteria.skills,
    );
    if (skills.length) {
      addMatch(
        Math.min(skills.length * SKILL_WEIGHT, MAX_SKILL_WEIGHT),
        `Description mentions ${listFormat.format(skills)}`,
        "skills",
      );
    }
  }

  const fitSummary = confirmedMatches.length
    ? `Matches your ${listFormat.format(confirmedMatches.slice(0, MAX_REASONS))}`
    : (location?.reason ?? "No confirmed matches for your search criteria");
  score -= missingInformation.length * MISSING_INFORMATION_PENALTY;
  return {
    score: Math.max(MIN_SCORE, Math.min(score, MAX_SCORE)),
    fitSummary,
    reasons: reasons.slice(0, MAX_REASONS),
    missingInformation,
  };
}
