import * as z from "zod";
import { MAX_SAVED_SEARCH_NAME_LENGTH } from "@/lib/domain/default-saved-search-name";
import { searchCriteriaSchema } from "@/lib/search/criteria";

function withoutNullFields(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== null),
  );
}

export const criteriaRequestSchema = z.preprocess(
  withoutNullFields,
  searchCriteriaSchema,
);

const savedSearchName = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(
    MAX_SAVED_SEARCH_NAME_LENGTH,
    `The name must be ${MAX_SAVED_SEARCH_NAME_LENGTH} characters or fewer.`,
  );

export const createSavedSearchSchema = z.strictObject({
  name: savedSearchName.optional(),
  criteria: criteriaRequestSchema,
});
