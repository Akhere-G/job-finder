import * as z from "zod";
import { savedSearchStatusEnum } from "@/db/enums";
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

export const savedSearchName = z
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

const hasChange = ({
  name,
  status,
  criteria,
  alertsEnabled,
}: {
  name?: string;
  status?: string;
  criteria?: unknown;
  alertsEnabled?: boolean;
}) =>
  name !== undefined ||
  status !== undefined ||
  criteria !== undefined ||
  alertsEnabled !== undefined;

export const updateSavedSearchSchema = z
  .strictObject({
    name: savedSearchName.optional(),
    status: z.enum(savedSearchStatusEnum.enumValues).optional(),
    criteria: criteriaRequestSchema.optional(),
    expectedCriteriaVersion: z.number().int().min(1).optional(),
    alertsEnabled: z.boolean().optional(),
  })
  .refine(hasChange, { error: "Send at least one change." })
  .refine(
    ({ criteria, expectedCriteriaVersion }) =>
      criteria === undefined || expectedCriteriaVersion !== undefined,
    {
      error: "Send the expectedCriteriaVersion you edited from.",
      path: ["expectedCriteriaVersion"],
    },
  );

export type SavedSearchChange = z.output<typeof updateSavedSearchSchema>;
