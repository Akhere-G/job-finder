import type { Resolver } from "react-hook-form";
import { flattenError } from "zod";
import type { TokenValue } from "@/components/search/TokenInput";
import type { SearchCriteria } from "@/lib/search/criteria";
import { tokensWithDraft } from "@/lib/search/search-field-options";
import {
  parseSearchValues,
  type SearchValues,
} from "@/lib/search/search-query";

export type SearchFormValues = Omit<SearchValues, "roles" | "skills"> & {
  roles: TokenValue;
  skills: TokenValue;
};

type FieldMessages = Record<string, { type: string; message: string }>;

type CriteriaValidation =
  | { success: true; criteria: SearchCriteria }
  | { success: false; errors: FieldMessages };

export function toFormDefaults(values: SearchValues): SearchFormValues {
  return {
    ...values,
    roles: { tokens: values.roles, draft: "" },
    skills: { tokens: values.skills, draft: "" },
  };
}

export function validateCriteriaValues({
  roles,
  skills,
  ...values
}: SearchFormValues): CriteriaValidation {
  const result = parseSearchValues({
    ...values,
    roles: tokensWithDraft(roles),
    skills: tokensWithDraft(skills),
  });
  if (result.success) return { success: true, criteria: result.data };

  const { fieldErrors } = flattenError(result.error);
  return {
    success: false,
    errors: Object.fromEntries(
      Object.entries(fieldErrors).map(([name, messages]) => [
        name,
        { type: "validation", message: [...new Set(messages)].join(" ") },
      ]),
    ),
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
