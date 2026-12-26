import * as z from "zod";
import {
  MAX_LIMIT,
  searchCriteriaSchema,
  type SearchCriteria,
} from "@/lib/search/criteria";

const LEGACY_SCHEMA_VERSION = 1;
const RETIRED_FIELDS = new Set([
  "schemaVersion",
  "yearsExperience",
  "seniority",
]);

const legacyRolesSchema = z.array(z.string());

type SnapshotFields = Record<string, unknown>;

export function toSearchCriteria(snapshot: unknown): SearchCriteria {
  const fields = withoutNulls(snapshot);
  const isLegacy =
    fields.schemaVersion === undefined ||
    fields.schemaVersion === LEGACY_SCHEMA_VERSION;
  const criteria = withoutRetired(fields);
  return searchCriteriaSchema.parse({
    ...criteria,
    roles: isLegacy
      ? upcastLegacyRoles(criteria.roles)
      : readRoles(criteria.roles),
    limit: MAX_LIMIT,
  });
}

function upcastLegacyRoles(roles: unknown): unknown {
  const titles = legacyRolesSchema.safeParse(roles);
  if (!titles.success) return readRoles(roles);
  return titles.data.map((title) => ({ title }));
}

function readRoles(roles: unknown): unknown {
  if (!Array.isArray(roles)) return roles;
  return roles.map((role) =>
    isObject(role) ? withoutRetired(withoutNulls(role)) : role,
  );
}

function withoutRetired(fields: SnapshotFields): SnapshotFields {
  const kept: SnapshotFields = {};
  for (const [name, member] of Object.entries(fields)) {
    if (!RETIRED_FIELDS.has(name)) kept[name] = member;
  }
  return kept;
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
