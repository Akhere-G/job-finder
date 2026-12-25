import * as z from "zod";
import { searchCriteriaSchema } from "@/lib/search/criteria";

function withoutNullFields(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== null),
  );
}

function withoutNullCriteriaFields(value: unknown): unknown {
  const criteria = withoutNullFields(value);
  if (typeof criteria !== "object" || criteria === null) return criteria;
  if (!("roles" in criteria) || !Array.isArray(criteria.roles)) {
    return criteria;
  }
  return { ...criteria, roles: criteria.roles.map(withoutNullFields) };
}

export const criteriaRequestSchema = z.preprocess(
  withoutNullCriteriaFields,
  searchCriteriaSchema,
);
