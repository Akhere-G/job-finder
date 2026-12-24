import type { JobWithoutEmbedding } from "@/db/job-schema";
import { normaliseText } from "@/lib/domain/normalise-text";
import {
  matchRoleTitle,
  type RoleTitleMatch,
} from "@/lib/domain/role-families";
import { MAX_SCORE, MIN_SCORE } from "@/lib/domain/score-range";
import { containsPhrase } from "@/lib/domain/text-match";
import { matchesUkLocation } from "@/lib/domain/uk-locations";
import { toDatabaseWorkMode } from "@/lib/domain/work-mode";
import type { SearchCriteria } from "./criteria";

const ROLE_WEIGHT = 30;
const FAMILY_ROLE_WEIGHT = 18;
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

type RoleMatch = { role: string; match: RoleTitleMatch };

function bestRoleMatch(
  roles: readonly string[],
  jobTitle: string,
): RoleMatch | undefined {
  let familyMatch: RoleMatch | undefined;
  for (const role of roles) {
    const match = matchRoleTitle(role, jobTitle);
    if (match.kind === "exact") return { role, match };
    if (match.kind === "family" && !familyMatch) familyMatch = { role, match };
  }
  return familyMatch;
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

  const roleMatch = bestRoleMatch(criteria.roles, job.title);
  if (roleMatch?.match.kind === "exact") {
    addMatch(ROLE_WEIGHT, `Title matches ${roleMatch.role}`, "role");
  } else if (roleMatch?.match.kind === "family") {
    addMatch(
      FAMILY_ROLE_WEIGHT,
      `Related ${roleMatch.match.family.label} role to ${roleMatch.role}`,
      "role",
    );
  }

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
  } else if (criteria.yearsExperience !== undefined) {
    const [min, max] = EXPERIENCE_BY_SENIORITY[job.seniority];
    if (criteria.yearsExperience >= min && criteria.yearsExperience <= max) {
      addMatch(
        EXPERIENCE_WEIGHT,
        "Title seniority aligns with your years of experience",
        "experience",
      );
    }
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
