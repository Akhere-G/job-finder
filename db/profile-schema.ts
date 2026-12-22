import { sql } from "drizzle-orm";
import {
  char,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth-schema";
import { auditFields } from "./audit-schema";
import {
  EMBEDDING_HASH_LENGTH,
  embeddingAllOrNone,
  embeddingFields,
} from "./embedding-schema";
import {
  MAX_PROFILE_SKILLS,
  MAX_PROFILE_SUMMARY_LENGTH,
  MAX_PROFILE_YEARS_EXPERIENCE,
} from "../lib/domain/profile-limits";

export const DEFAULT_PROFILE_TIMEZONE = "Europe/London";

export const profiles = pgTable(
  "profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    summary: text("summary"),
    skills: text("skills")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    yearsExperience: smallint("years_experience"),
    version: integer("version").notNull().default(1),
    timezone: text("timezone").notNull().default(DEFAULT_PROFILE_TIMEZONE),
    onboardedAt: timestamp("onboarded_at", { withTimezone: true }),
    embeddingInputHash: char("embedding_input_hash", {
      length: EMBEDDING_HASH_LENGTH,
    }),
    ...embeddingFields,
    ...auditFields,
  },
  (table) => [
    embeddingAllOrNone("profiles_embedding_all_or_none", table),
    check(
      "profiles_summary_length",
      sql`char_length(${table.summary}) <= ${sql.raw(String(MAX_PROFILE_SUMMARY_LENGTH))}`,
    ),
    check(
      "profiles_skills_count",
      sql`cardinality(${table.skills}) <= ${sql.raw(String(MAX_PROFILE_SKILLS))}`,
    ),
    check(
      "profiles_years_experience_range",
      sql`${table.yearsExperience} BETWEEN 0 AND ${sql.raw(String(MAX_PROFILE_YEARS_EXPERIENCE))}`,
    ),
    index("profiles_onboarded_at_idx").on(table.onboardedAt),
  ],
);

export type Profile = typeof profiles.$inferSelect;
