import type { ZodSafeParseResult } from "zod";
import { mergeRoles } from "@/lib/domain/merge-roles";
import { searchCriteriaSchema, type SearchCriteria } from "./criteria";

type SearchQuery = Record<string, string | string[] | undefined>;

export type SearchRoleValues = { title: string; years: string };

function emptyRoles(): SearchRoleValues[] {
  return [{ title: "", years: "" }];
}

export const defaultSearchValues = {
  roles: emptyRoles(),
  location: "uk",
  workMode: "unspecified",
  seniority: "",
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

function readRoles(
  titles: string[],
  roleYears: string[],
  legacyYears: string | undefined,
): SearchRoleValues[] {
  if (!titles.length) return emptyRoles();
  return titles.map((title, index) => ({
    title,
    years: roleYears.length ? (roleYears[index] ?? "") : (legacyYears ?? ""),
  }));
}

export function readSearchValues(
  query: SearchQuery | URLSearchParams,
): SearchValues {
  const value = (key: string) =>
    query instanceof URLSearchParams ? query.getAll(key) : query[key];

  return {
    roles: readRoles(
      all(value("roles")),
      all(value("roleYears")),
      first(value("yearsExperience")),
    ),
    location: first(value("location")) ?? defaultSearchValues.location,
    workMode: first(value("workMode")) ?? defaultSearchValues.workMode,
    seniority: first(value("seniority")) ?? "",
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

function isBlankRole(role: SearchRoleValues) {
  return !role.title.trim() && !role.years.trim();
}

function readRoleValues(roles: SearchRoleValues[]) {
  return roles
    .filter((role) => !isBlankRole(role))
    .map((role) => {
      const yearsExperience = readWholeNumber(role.years);
      return {
        title: role.title,
        ...(yearsExperience !== undefined && { yearsExperience }),
      };
    });
}

export type SearchRoleErrorKey = `roles.${number}.${keyof SearchRoleValues}`;

function roleField(field: PropertyKey): keyof SearchRoleValues | undefined {
  if (field === "title") return "title";
  if (field === "yearsExperience") return "years";
  return undefined;
}

export function roleErrorKey(
  roles: readonly SearchRoleValues[],
  path: readonly PropertyKey[],
): SearchRoleErrorKey | undefined {
  const [, filteredIndex, field] = path;
  if (typeof filteredIndex !== "number" || field === undefined) return;
  const rows = roles.flatMap((role, index) =>
    isBlankRole(role) ? [] : [index],
  );
  const row = rows[filteredIndex];
  const name = roleField(field);
  if (row === undefined || !name) return;
  return `roles.${row}.${name}`;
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
    ...(values.seniority && { seniority: values.seniority }),
    ...(minSalary !== undefined && {
      minSalary,
      salaryPeriod: values.salaryPeriod || undefined,
      salaryCurrency: values.salaryCurrency || undefined,
    }),
    ...(skills.length && { skills }),
  });
}

export function searchHref(
  path: "/jobs" | `/jobs/${string}` | "/search" | "/searches/new",
  criteria: SearchCriteria,
) {
  const query = new URLSearchParams();
  const anyRoleYears = criteria.roles.some(
    (role) => role.yearsExperience !== undefined,
  );
  for (const role of criteria.roles) {
    query.append("roles", role.title);
    if (anyRoleYears) {
      query.append("roleYears", String(role.yearsExperience ?? ""));
    }
  }
  query.set("location", criteria.location);
  query.set("workMode", criteria.workMode);
  if (criteria.seniority) query.set("seniority", criteria.seniority);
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
    roles: criteria.roles.map((role) => ({
      title: role.title,
      years: String(role.yearsExperience ?? ""),
    })),
    location: criteria.location,
    workMode: criteria.workMode,
    seniority: criteria.seniority ?? "",
    minSalary: String(criteria.minSalary ?? ""),
    salaryPeriod: criteria.salaryPeriod ?? defaultSearchValues.salaryPeriod,
    salaryCurrency:
      criteria.salaryCurrency ?? defaultSearchValues.salaryCurrency,
    skills: criteria.skills ?? [],
  };
}
