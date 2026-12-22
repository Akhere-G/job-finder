import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth-schema";
import { auditFields } from "./audit-schema";
import {
  EMBEDDING_HASH_LENGTH,
  embeddingAllOrNone,
  embeddingFields,
} from "./embedding-schema";
import { savedSearchStatusEnum } from "./enums";
import { searchRuns } from "./search-run-schema";
import { MAX_SAVED_SEARCH_NAME_LENGTH } from "../lib/domain/default-saved-search-name";

export const CRITERIA_HASH_LENGTH = 64;

export const savedSearches = pgTable(
  "saved_searches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    criteria: jsonb("criteria").notNull(),
    criteriaHash: char("criteria_hash", {
      length: CRITERIA_HASH_LENGTH,
    }).notNull(),
    criteriaVersion: integer("criteria_version").notNull().default(1),
    status: savedSearchStatusEnum("status").notNull().default("active"),
    alertsEnabled: boolean("alerts_enabled").notNull().default(false),
    latestSearchRunId: uuid("latest_search_run_id").references(
      (): AnyPgColumn => searchRuns.id,
      { onDelete: "set null" },
    ),
    embeddingInputHash: char("embedding_input_hash", {
      length: EMBEDDING_HASH_LENGTH,
    }),
    ...embeddingFields,
    ...auditFields,
  },
  (table) => [
    embeddingAllOrNone("saved_searches_embedding_all_or_none", table),
    index("saved_searches_user_id_status_idx").on(table.userId, table.status),
    index("saved_searches_active_idx")
      .on(table.status)
      .where(sql`${table.status} = 'active'`),
    check(
      "saved_searches_name_length",
      sql`char_length(${table.name}) BETWEEN 1 AND ${sql.raw(String(MAX_SAVED_SEARCH_NAME_LENGTH))}`,
    ),
    check(
      "saved_searches_criteria_version",
      sql`${table.criteriaVersion} >= 1`,
    ),
  ],
);

export type SavedSearch = typeof savedSearches.$inferSelect;
