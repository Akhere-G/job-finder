import type { JobWithoutEmbedding } from "@/db/job-schema";
import { normaliseText } from "@/lib/domain/normalise-text";
import { matchRoleTitle } from "@/lib/domain/role-families";
import { containsPhrase } from "@/lib/domain/text-match";
import { matchesUkLocation } from "@/lib/domain/uk-locations";
import { toApiWorkMode, toDatabaseWorkMode } from "@/lib/domain/work-mode";
import type { SearchCriteria, SearchRole } from "./criteria";
import { seniorityLabels, workModeLabels } from "./search-field-options";

export { normaliseText };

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
const NO_WEIGHT = 0;
export const MAX_REASONS = 3;
const NO_MAX_EXPERIENCE = Number.POSITIVE_INFINITY;

const EXPERIENCE_BY_SENIORITY = {
  intern: [0, 1],
  junior: [0, 2],
  mid: [2, 5],
  senior: [5, 8],
  lead: [8, NO_MAX_EXPERIENCE],
} as const;

const SUMMARY_LABELS = {
  role: "role",
  location: "location",
  work_mode: "work mode",
  level: "level",
  experience: "experience",
  salary: "salary",
  skills: "skills",
} as const;

const listFormat = new Intl.ListFormat("en-GB");

export type FitJob = Pick<
  JobWithoutEmbedding,
  | "title"
  | "locationText"
  | "locationScope"
  | "locationPlaces"
  | "workMode"
  | "seniority"
  | "salaryMin"
  | "salaryMax"
  | "salaryCurrency"
  | "salaryPeriod"
  | "description"
>;

export type FitCriterion = keyof typeof SUMMARY_LABELS;
export type FitVerdict = "matches" | "partial" | "doesnt_match" | "not_stated";
export type FitRow = {
  criterion: FitCriterion;
  verdict: FitVerdict;
  detail: string;
};
export type WeightedFitRow = FitRow & { weight: number };
export type FitAssessment = { fitSummary: string; rows: WeightedFitRow[] };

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

function fitRow(
  criterion: FitCriterion,
  verdict: FitVerdict,
  detail: string,
  weight = NO_WEIGHT,
): WeightedFitRow {
  return { criterion, verdict, detail, weight };
}

function matchedRole(
  job: FitJob,
  roles: readonly SearchRole[],
): SearchRole | undefined {
  const title = normaliseText(job.title);
  let best: { role: SearchRole; length: number } | undefined;
  for (const role of roles) {
    const phrase = normaliseText(role.title);
    if (best && phrase.length <= best.length) continue;
    if (containsPhrase(title, phrase)) best = { role, length: phrase.length };
  }
  return best?.role;
}

function familyMatch(
  job: FitJob,
  roles: readonly SearchRole[],
): { role: SearchRole; label: string } | undefined {
  for (const role of roles) {
    const match = matchRoleTitle(role.title, job.title);
    if (match.kind === "family") return { role, label: match.family.label };
  }
}

function roleRow(criteria: SearchCriteria, job: FitJob): WeightedFitRow {
  const role = matchedRole(job, criteria.roles);
  if (role) {
    return fitRow(
      "role",
      "matches",
      `Title matches ${role.title}`,
      ROLE_WEIGHT,
    );
  }
  const related = familyMatch(job, criteria.roles);
  if (related) {
    return fitRow(
      "role",
      "partial",
      `Related ${related.label} role to ${related.role.title}`,
      FAMILY_ROLE_WEIGHT,
    );
  }
  return fitRow(
    "role",
    "doesnt_match",
    "Title doesn't include any of your roles",
  );
}

function locationRow(criteria: SearchCriteria, job: FitJob): WeightedFitRow {
  if (job.locationScope === "unknown") {
    return fitRow("location", "not_stated", "Job location unknown");
  }
  if (job.locationScope === "non_uk") {
    return fitRow(
      "location",
      "doesnt_match",
      "Listed location is outside the UK",
    );
  }
  if (job.locationScope === "remote_uk_eligible") {
    const detail = /\bemea\b/i.test(job.locationText ?? "")
      ? "Remote (EMEA) — check UK eligibility"
      : "Remote region listed — check UK eligibility";
    return fitRow("location", "partial", detail, PARTIAL_LOCATION_WEIGHT);
  }

  if (criteria.location === "uk") {
    return fitRow(
      "location",
      "matches",
      "Listed location is in the UK",
      LOCATION_WEIGHT,
    );
  }
  const matchingPlace = job.locationPlaces.find((place) =>
    matchesUkLocation(place, criteria.location),
  );
  if (matchingPlace) {
    return fitRow(
      "location",
      "matches",
      `Listed location includes ${matchingPlace}`,
      LOCATION_WEIGHT,
    );
  }

  const acceptsRemote =
    criteria.workMode === "remote" || criteria.workMode === "unspecified";
  if (acceptsRemote && job.workMode === "remote") {
    return fitRow(
      "location",
      "matches",
      "Remote role with a UK location",
      LOCATION_WEIGHT,
    );
  }
  if (acceptsRemote || criteria.workMode === "hybrid") {
    return fitRow(
      "location",
      "partial",
      "UK location listed. Check whether it suits you.",
      PARTIAL_LOCATION_WEIGHT,
    );
  }
  return fitRow(
    "location",
    "doesnt_match",
    "Listed location isn't in your chosen area",
  );
}

function workModeRow(
  criteria: SearchCriteria,
  job: FitJob,
): WeightedFitRow | undefined {
  if (job.workMode === "unspecified") {
    return fitRow("work_mode", "not_stated", "Work mode not listed");
  }
  if (criteria.workMode === "unspecified") return;
  if (job.workMode === toDatabaseWorkMode(criteria.workMode)) {
    return fitRow(
      "work_mode",
      "matches",
      "Matches your preferred work mode",
      WORK_MODE_WEIGHT,
    );
  }
  const listedMode = workModeLabels[toApiWorkMode(job.workMode)];
  return fitRow(
    "work_mode",
    "doesnt_match",
    `Listed as ${listedMode.toLowerCase()}`,
  );
}

function levelRow(
  criteria: SearchCriteria,
  job: FitJob,
): WeightedFitRow | undefined {
  if (!criteria.seniority || job.seniority === "unknown") return;
  if (job.seniority === criteria.seniority) {
    return fitRow(
      "level",
      "matches",
      "Title seniority matches your level",
      LEVEL_WEIGHT,
    );
  }
  return fitRow(
    "level",
    "doesnt_match",
    `Title reads as ${seniorityLabels[job.seniority].toLowerCase()}`,
  );
}

function experienceRow(
  criteria: SearchCriteria,
  job: FitJob,
): WeightedFitRow | undefined {
  if (job.seniority === "unknown") {
    return fitRow("experience", "not_stated", "Job seniority unknown");
  }
  const years = matchedRole(job, criteria.roles)?.yearsExperience;
  if (years === undefined) return;
  const [min, max] = EXPERIENCE_BY_SENIORITY[job.seniority];
  if (years >= min && years <= max) {
    return fitRow(
      "experience",
      "matches",
      "Title seniority aligns with your years of experience",
      EXPERIENCE_WEIGHT,
    );
  }
  return fitRow(
    "experience",
    "doesnt_match",
    "Title seniority doesn't align with your years of experience",
  );
}

function salaryRow(
  criteria: SearchCriteria,
  job: FitJob,
): WeightedFitRow | undefined {
  if (job.salaryMin === null && job.salaryMax === null) {
    return fitRow("salary", "not_stated", "Salary not listed");
  }
  if (criteria.minSalary === undefined) return;
  if (
    job.salaryCurrency !== criteria.salaryCurrency ||
    job.salaryPeriod !== criteria.salaryPeriod
  ) {
    return fitRow(
      "salary",
      "not_stated",
      "Salary not comparable in your chosen currency and period",
    );
  }
  if (job.salaryMin === null) {
    return fitRow("salary", "not_stated", "Salary minimum not listed");
  }
  if (job.salaryMin >= criteria.minSalary) {
    return fitRow(
      "salary",
      "matches",
      "Listed salary meets your minimum",
      SALARY_WEIGHT,
    );
  }
  return fitRow(
    "salary",
    "doesnt_match",
    "Listed salary is below your minimum",
  );
}

function skillsRow(
  criteria: SearchCriteria,
  job: FitJob,
): WeightedFitRow | undefined {
  if (!job.description?.trim()) {
    return fitRow("skills", "not_stated", "Job description not listed");
  }
  if (!criteria.skills?.length) return;
  const skills = matchingSkills(
    normaliseText(job.description),
    criteria.skills,
  );
  if (!skills.length) {
    return fitRow(
      "skills",
      "doesnt_match",
      "Description doesn't mention your skills",
    );
  }
  return fitRow(
    "skills",
    "matches",
    `Description mentions ${listFormat.format(skills)}`,
    Math.min(skills.length * SKILL_WEIGHT, MAX_SKILL_WEIGHT),
  );
}

function summarise(rows: WeightedFitRow[]): string {
  const confirmed: string[] = [];
  for (const row of rows) {
    if (row.verdict === "matches")
      confirmed.push(SUMMARY_LABELS[row.criterion]);
  }
  if (confirmed.length) {
    return `Matches your ${listFormat.format(confirmed.slice(0, MAX_REASONS))}`;
  }
  const location = rows.find(
    (row) => row.criterion === "location" && row.weight > NO_WEIGHT,
  );
  return location?.detail ?? "No confirmed matches for your search criteria";
}

export function assessFit(
  criteria: SearchCriteria,
  job: FitJob,
): FitAssessment {
  const rows: WeightedFitRow[] = [];
  for (const row of [
    roleRow(criteria, job),
    locationRow(criteria, job),
    workModeRow(criteria, job),
    levelRow(criteria, job),
    experienceRow(criteria, job),
    salaryRow(criteria, job),
    skillsRow(criteria, job),
  ]) {
    if (row) rows.push(row);
  }
  return { fitSummary: summarise(rows), rows };
}

export function explainFit(
  criteria: SearchCriteria,
  job: FitJob,
): { fitSummary: string; rows: FitRow[] } {
  const { fitSummary, rows } = assessFit(criteria, job);
  const publicRows: FitRow[] = [];
  for (const { criterion, verdict, detail } of rows) {
    publicRows.push({ criterion, verdict, detail });
  }
  return { fitSummary, rows: publicRows };
}
