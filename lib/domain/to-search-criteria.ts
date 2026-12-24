import * as z from "zod";
import {
  MAX_LIMIT,
  searchCriteriaSchema,
  type SearchCriteria,
} from "@/lib/search/criteria";

const LEGACY_SCHEMA_VERSION = 1;

const legacyRolesSchema = z.array(z.string());

type SnapshotFields = Record<string, unknown>;

export function toSearchCriteria(snapshot: unknown): SearchCriteria {
  const { schemaVersion, ...fields } = withoutNulls(snapshot);
  const isLegacy =
    schemaVersion === undefined || schemaVersion === LEGACY_SCHEMA_VERSION;
  const criteria = isLegacy ? upcastLegacyRoles(fields) : fields;
  return searchCriteriaSchema.parse({
    ...criteria,
    roles: readRoles(criteria.roles),
    limit: MAX_LIMIT,
  });
}

function upcastLegacyRoles(fields: SnapshotFields): SnapshotFields {
  const titles = legacyRolesSchema.safeParse(fields.roles);
  if (!titles.success) return fields;
  const { yearsExperience, ...rest } = fields;
  return {
    ...rest,
    roles: titles.data.map((title) => ({
      title,
      ...(yearsExperience !== undefined && { yearsExperience }),
    })),
  };
}

function readRoles(roles: unknown): unknown {
  if (!Array.isArray(roles)) return roles;
  return roles.map((role) => (isObject(role) ? withoutNulls(role) : role));
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

function withoutNulls(value: unknown): SnapshotFields {
  const fields: SnapshotFields = {};
  if (!isObject(value)) return fields;
  for (const [name, member] of Object.entries(value)) {
    if (member !== null) fields[name] = member;
  }
  return fields;
}
