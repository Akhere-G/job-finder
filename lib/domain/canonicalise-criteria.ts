import { mergeRoles } from "@/lib/domain/merge-roles";
import type { SearchCriteria } from "@/lib/search/criteria";

export const CRITERIA_SCHEMA_VERSION = 2;

export type CanonicalRole = {
  title: string;
  yearsExperience: number | null;
};

export type CanonicalCriteria = {
  schemaVersion: typeof CRITERIA_SCHEMA_VERSION;
  roles: CanonicalRole[];
  location: SearchCriteria["location"];
  workMode: SearchCriteria["workMode"];
  seniority?: NonNullable<SearchCriteria["seniority"]>;
  minSalary: number | null;
  salaryPeriod: NonNullable<SearchCriteria["salaryPeriod"]> | null;
  salaryCurrency: NonNullable<SearchCriteria["salaryCurrency"]> | null;
  skills: string[];
};

type CriteriaInput = Pick<SearchCriteria, "roles" | "location" | "workMode"> & {
  skills?: SearchCriteria["skills"];
  limit?: SearchCriteria["limit"];
  seniority?: SearchCriteria["seniority"] | null;
  minSalary?: SearchCriteria["minSalary"] | null;
  salaryPeriod?: SearchCriteria["salaryPeriod"] | null;
  salaryCurrency?: SearchCriteria["salaryCurrency"] | null;
};

export function compareCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  return left > right ? 1 : 0;
}

function normaliseTerms(terms: readonly string[]): string[] {
  const normalised = terms.map((term) => term.trim().toLowerCase());
  return [...new Set(normalised)].sort(compareCodeUnits);
}

function normaliseRoles(roles: SearchCriteria["roles"]): CanonicalRole[] {
  return mergeRoles(roles)
    .map((role) => ({
      title: role.title.trim().toLowerCase(),
      yearsExperience: role.yearsExperience ?? null,
    }))
    .sort((left, right) => compareCodeUnits(left.title, right.title));
}

export function canonicaliseCriteria(
  criteria: CriteriaInput,
): CanonicalCriteria {
  return {
    schemaVersion: CRITERIA_SCHEMA_VERSION,
    roles: normaliseRoles(criteria.roles),
    location: criteria.location,
    workMode: criteria.workMode,
    ...(criteria.seniority && { seniority: criteria.seniority }),
    minSalary: criteria.minSalary ?? null,
    salaryPeriod: criteria.salaryPeriod ?? null,
    salaryCurrency: criteria.salaryCurrency ?? null,
    skills: normaliseTerms(criteria.skills ?? []),
  };
}
