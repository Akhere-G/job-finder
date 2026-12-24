import type { SearchCriteria } from "@/lib/search/criteria";

export const CRITERIA_SCHEMA_VERSION = 1;

export type CanonicalCriteria = {
  schemaVersion: typeof CRITERIA_SCHEMA_VERSION;
  roles: string[];
  location: SearchCriteria["location"];
  workMode: SearchCriteria["workMode"];
  yearsExperience: number | null;
  seniority?: NonNullable<SearchCriteria["seniority"]>;
  minSalary: number | null;
  salaryPeriod: NonNullable<SearchCriteria["salaryPeriod"]> | null;
  salaryCurrency: NonNullable<SearchCriteria["salaryCurrency"]> | null;
  skills: string[];
};

type CriteriaInput = Pick<SearchCriteria, "roles" | "location" | "workMode"> & {
  skills?: SearchCriteria["skills"];
  limit?: SearchCriteria["limit"];
  yearsExperience?: SearchCriteria["yearsExperience"] | null;
  seniority?: SearchCriteria["seniority"] | null;
  minSalary?: SearchCriteria["minSalary"] | null;
  salaryPeriod?: SearchCriteria["salaryPeriod"] | null;
  salaryCurrency?: SearchCriteria["salaryCurrency"] | null;
};

function normaliseTerms(terms: readonly string[]): string[] {
  const normalised = terms.map((term) => term.trim().toLowerCase());
  return [...new Set(normalised)].sort();
}

export function canonicaliseCriteria(
  criteria: CriteriaInput,
): CanonicalCriteria {
  return {
    schemaVersion: CRITERIA_SCHEMA_VERSION,
    roles: normaliseTerms(criteria.roles),
    location: criteria.location,
    workMode: criteria.workMode,
    yearsExperience: criteria.yearsExperience ?? null,
    ...(criteria.seniority && { seniority: criteria.seniority }),
    minSalary: criteria.minSalary ?? null,
    salaryPeriod: criteria.salaryPeriod ?? null,
    salaryCurrency: criteria.salaryCurrency ?? null,
    skills: normaliseTerms(criteria.skills ?? []),
  };
}
