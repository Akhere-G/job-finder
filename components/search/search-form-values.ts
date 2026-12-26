import { set, type FieldErrors, type Resolver } from "react-hook-form";
import type { ZodError } from "zod";
import type { TokenValue } from "@/components/search/TokenInput";
import type { SearchCriteria } from "@/lib/search/criteria";
import { salaryChoice, salaryFromChoice } from "@/lib/search/salary-floors";
import { tokensWithDraft } from "@/lib/search/search-field-options";
import {
  parseSearchValues,
  type SearchValues,
} from "@/lib/search/search-query";

export type SearchFormValues = Omit<SearchValues, "roles" | "skills"> & {
  roles: TokenValue;
  skills: TokenValue;
  salary: string;
};

type CriteriaValidation =
  | { success: true; criteria: SearchCriteria }
  | { success: false; errors: FieldErrors<SearchFormValues> };

const IGNORED_ERROR_KEYS = new Set(["ref", "type", "types", "message"]);
const SALARY_FIELDS = new Set(["minSalary", "salaryPeriod", "salaryCurrency"]);

export function toFormDefaults(values: SearchValues): SearchFormValues {
  return {
    ...values,
    roles: { tokens: values.roles, draft: "" },
    skills: { tokens: values.skills, draft: "" },
    salary: salaryChoice(values),
  };
}

export function errorMessages(errors: unknown): string[] {
  if (!errors || typeof errors !== "object") return [];
  const own =
    "message" in errors && typeof errors.message === "string"
      ? [errors.message]
      : [];
  const nested = Object.entries(errors)
    .filter(([key]) => !IGNORED_ERROR_KEYS.has(key))
    .flatMap(([, value]) => errorMessages(value));
  return [...new Set([...own, ...nested])].filter(Boolean);
}

function fieldName(path: PropertyKey[]): string {
  const name = String(path[0]);
  return SALARY_FIELDS.has(name) ? "salary" : name;
}

function criteriaErrors(error: ZodError): FieldErrors<SearchFormValues> {
  const messages = new Map<string, Set<string>>();
  for (const issue of error.issues) {
    const name = fieldName(issue.path);
    const named = messages.get(name) ?? new Set<string>();
    named.add(issue.message);
    messages.set(name, named);
  }
  const errors: FieldErrors<SearchFormValues> = {};
  for (const [name, named] of messages) {
    set(errors, name, { type: "validation", message: [...named].join(" ") });
  }
  return errors;
}

function validateCriteriaValues({
  roles,
  skills,
  salary,
  ...values
}: SearchFormValues): CriteriaValidation {
  const searchValues = {
    ...values,
    ...salaryFromChoice(salary, values),
    roles: tokensWithDraft(roles),
    skills: tokensWithDraft(skills),
  };
  const result = parseSearchValues(searchValues);
  if (result.success) return { success: true, criteria: result.data };
  return {
    success: false,
    errors: criteriaErrors(result.error),
  };
}

export const resolveSearchForm: Resolver<
  SearchFormValues,
  unknown,
  SearchCriteria
> = (values) => {
  const validation = validateCriteriaValues(values);
  if (validation.success) return { values: validation.criteria, errors: {} };
  return { values: {}, errors: validation.errors };
};
