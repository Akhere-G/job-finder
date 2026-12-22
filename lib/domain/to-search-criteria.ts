import {
  MAX_LIMIT,
  searchCriteriaSchema,
  type SearchCriteria,
} from "@/lib/search/criteria";

const NON_CRITERIA_FIELDS = new Set(["schemaVersion"]);

export function toSearchCriteria(snapshot: unknown): SearchCriteria {
  const fields: Record<string, unknown> = {};
  if (typeof snapshot === "object" && snapshot !== null) {
    for (const [name, value] of Object.entries(snapshot)) {
      if (value === null || NON_CRITERIA_FIELDS.has(name)) continue;
      fields[name] = value;
    }
  }
  return searchCriteriaSchema.parse({ ...fields, limit: MAX_LIMIT });
}
