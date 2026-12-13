import { searchCriteriaSchema, type SearchCriteria } from "./criteria";

type SearchQuery = Record<string, string | string[] | undefined>;

export const defaultSearchValues = {
  roles: [] as string[],
  location: "uk",
  workMode: "unspecified",
  yearsExperience: "",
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

export function readSearchValues(query: SearchQuery): SearchValues {
  return {
    roles: all(query.roles),
    location: first(query.location) ?? defaultSearchValues.location,
    workMode: first(query.workMode) ?? defaultSearchValues.workMode,
    yearsExperience: first(query.yearsExperience) ?? "",
    minSalary: first(query.minSalary) ?? "",
    salaryPeriod: first(query.salaryPeriod) ?? defaultSearchValues.salaryPeriod,
    salaryCurrency:
      first(query.salaryCurrency) ?? defaultSearchValues.salaryCurrency,
    skills: all(query.skills),
  };
}

function readWholeNumber(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : NaN;
}

export function parseSearchValues(values: SearchValues) {
  const minSalary = readWholeNumber(values.minSalary);
  const skills = [
    ...new Set(values.skills.map((skill) => skill.trim().toLowerCase())),
  ];

  return searchCriteriaSchema.safeParse({
    roles: values.roles,
    location: values.location,
    workMode: values.workMode,
    yearsExperience: readWholeNumber(values.yearsExperience),
    ...(minSalary !== undefined && {
      minSalary,
      salaryPeriod: values.salaryPeriod || undefined,
      salaryCurrency: values.salaryCurrency || undefined,
    }),
    ...(skills.length && { skills }),
  });
}

export function searchHref(
  path: "/jobs" | "/search",
  criteria: SearchCriteria,
) {
  const query = new URLSearchParams();
  for (const role of criteria.roles) query.append("roles", role);
  query.set("location", criteria.location);
  query.set("workMode", criteria.workMode);
  if (criteria.yearsExperience !== undefined) {
    query.set("yearsExperience", String(criteria.yearsExperience));
  }
  if (criteria.minSalary !== undefined) {
    query.set("minSalary", String(criteria.minSalary));
    if (criteria.salaryPeriod) query.set("salaryPeriod", criteria.salaryPeriod);
    if (criteria.salaryCurrency)
      query.set("salaryCurrency", criteria.salaryCurrency);
  }
  for (const skill of criteria.skills ?? []) query.append("skills", skill);
  return `${path}?${query}`;
}
