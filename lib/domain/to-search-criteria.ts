import * as z from "zod";
import {
  MAX_LIMIT,
  searchCriteriaSchema,
  type SearchCriteria,
} from "@/lib/search/criteria";

const NON_CRITERIA_FIELDS = new Set(["schemaVersion"]);
const ROLE_YEARS_SCHEMA_VERSION = 2;

const snapshotRolesSchema = z.array(
  z.object({
    title: z.string(),
    yearsExperience: z.number().nullable(),
  }),
);

type SnapshotRoles = z.infer<typeof snapshotRolesSchema>;

export function toSearchCriteria(snapshot: unknown): SearchCriteria {
  const fields = criteriaFields(snapshot);
  if (fields.schemaVersion === ROLE_YEARS_SCHEMA_VERSION) {
    Object.assign(
      fields,
      flattenRoles(snapshotRolesSchema.parse(fields.roles)),
    );
  }
  for (const name of NON_CRITERIA_FIELDS) delete fields[name];
  return searchCriteriaSchema.parse({ ...fields, limit: MAX_LIMIT });
}

function criteriaFields(snapshot: unknown): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  if (typeof snapshot !== "object" || snapshot === null) return fields;
  for (const [name, value] of Object.entries(snapshot)) {
    if (value !== null) fields[name] = value;
  }
  return fields;
}

function flattenRoles(roles: SnapshotRoles): Record<string, unknown> {
  const titles: string[] = [];
  let largestYears: number | undefined;
  for (const role of roles) {
    titles.push(role.title);
    if (role.yearsExperience === null) continue;
    if (largestYears === undefined || role.yearsExperience > largestYears) {
      largestYears = role.yearsExperience;
    }
  }
  if (largestYears === undefined) return { roles: titles };
  return { roles: titles, yearsExperience: largestYears };
}
