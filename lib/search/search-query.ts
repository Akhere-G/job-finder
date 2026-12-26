import type { ZodSafeParseResult } from "zod";
import { mergeRoles } from "@/lib/domain/merge-roles";
import { searchCriteriaSchema, type SearchCriteria } from "./criteria";

type SearchQuery = Record<string, string | string[] | undefined>;

export const defaultSearchValues = {
  roles: [] as string[],
  location: "uk",
  workMode: "unspecified",
  minSalary: "",
  salaryPeriod: "year",
  salaryCurrency: "GBP",
  skills: [] as string[],
};

export type SearchValues = typeof defaultSearchValues;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function all(value: string | string[] | undefined) {
  return typeof value === "string" ? [value] : (value ?? []);
}

export function readSearchValues(
  query: SearchQuery | URLSearchParams,
): SearchValues {
  const value = (key: string) =>
    query instanceof URLSearchParams ? query.getAll(key) : query[key];

  return {
    roles: all(value("roles")),
    location: first(value("location")) ?? defaultSearchValues.location,
    workMode: first(value("workMode")) ?? defaultSearchValues.workMode,
    minSalary: first(value("minSalary")) ?? "",
    salaryPeriod:
      first(value("salaryPeriod")) ?? defaultSearchValues.salaryPeriod,
    salaryCurrency:
      first(value("salaryCurrency")) ?? defaultSearchValues.salaryCurrency,
    skills: all(value("skills")),
  };
}

function readWholeNumber(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : NaN;
}

function readRoleValues(roles: readonly string[]) {
  const titles: { title: string }[] = [];
  for (const title of roles) {
    if (title.trim()) titles.push({ title });
  }
  return titles;
}

export function parseSearchValues(
  values: SearchValues,
): ZodSafeParseResult<SearchCriteria> {
  const result = validateSearchValues(values);
  if (!result.success) return result;
  return {
    success: true,
    data: { ...result.data, roles: mergeRoles(result.data.roles) },
  };
}

function validateSearchValues(values: SearchValues) {
  const minSalary = readWholeNumber(values.minSalary);
  const skills = [
    ...new Set(values.skills.map((skill) => skill.trim().toLowerCase())),
  ];

  return searchCriteriaSchema.safeParse({
    roles: readRoleValues(values.roles),
    location: values.location,
    workMode: values.workMode,
    ...(minSalary !== undefined && {
      minSalary,
      salaryPeriod: values.salaryPeriod || undefined,
      salaryCurrency: values.salaryCurrency || undefined,
    }),
    ...(skills.length && { skills }),
  });
}

export function searchHref(
  path: `/jobs/${string}` | "/search",
  criteria: SearchCriteria,
) {
  const query = new URLSearchParams();
  for (const role of criteria.roles) query.append("roles", role.title);
  query.set("location", criteria.location);
  query.set("workMode", criteria.workMode);
  if (criteria.minSalary !== undefined) {
    query.set("minSalary", String(criteria.minSalary));
    if (criteria.salaryPeriod) query.set("salaryPeriod", criteria.salaryPeriod);
    if (criteria.salaryCurrency)
      query.set("salaryCurrency", criteria.salaryCurrency);
  }
  for (const skill of criteria.skills ?? []) query.append("skills", skill);
  return `${path}?${query}`;
}

export function criteriaToSearchValues(criteria: SearchCriteria): SearchValues {
  return {
    roles: criteria.roles.map((role) => role.title),
    location: criteria.location,
    workMode: criteria.workMode,
    minSalary: String(criteria.minSalary ?? ""),
    salaryPeriod: criteria.salaryPeriod ?? defaultSearchValues.salaryPeriod,
    salaryCurrency:
      criteria.salaryCurrency ?? defaultSearchValues.salaryCurrency,
    skills: criteria.skills ?? [],
  };
}
