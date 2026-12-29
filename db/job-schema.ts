import {
  integer,
  pgTable,
  text,
  timestamp,
  check,
  unique,
  index,
  uuid,
  char,
} from "drizzle-orm/pg-core";
import { employerBoards } from "./employer-schema";
import {
  employmentTypeEnum,
  locationScopeEnum,
  providerEnum,
  salaryPeriodEnum,
  seniorityEnum,
  workModeEnum,
} from "./enums";
import { auditFields } from "./audit-schema";
import {
  EMBEDDING_HASH_LENGTH,
  embeddingAllOrNone,
  embeddingFields,
} from "./embedding-schema";
import { isNull, sql } from "drizzle-orm";

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    boardId: uuid("board_id")
      .references(() => employerBoards.id, {
        onDelete: "restrict",
      })
      .notNull(),
    externalSource: providerEnum("external_source").notNull(),
    externalId: text("external_id").notNull(),
    title: text("title").notNull(),
    seniority: seniorityEnum("seniority").notNull().default("unknown"),
    locationText: text("location_text"),
    locationScope: locationScopeEnum("location_scope")
      .notNull()
      .default("unknown"),
    locationPlaces: text("location_places").array().notNull().default([]),
    jobLocationKeys: text("job_location_keys").array().notNull().default([]),
    workMode: workModeEnum("work_mode").notNull().default("unspecified"),
    employmentType: employmentTypeEnum("employment_type")
      .notNull()
      .default("unknown"),
    salaryMin: integer("salary_min"),
    salaryMax: integer("salary_max"),
    salaryCurrency: char("salary_currency", { length: 3 }),
    salaryPeriod: salaryPeriodEnum("salary_period"),
    description: text("description"),
    applyUrl: text("apply_url").notNull(),
    postedAt: timestamp("posted_at", {
      withTimezone: true,
    }),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    contentHash: text("content_hash").notNull(),
    contentChangedAt: timestamp("content_changed_at", {
      withTimezone: true,
    }).notNull(),
    embeddingInputHash: char("embedding_input_hash", {
      length: EMBEDDING_HASH_LENGTH,
    }).notNull(),
    ...embeddingFields,
    ...auditFields,
  },
  (table) => [
    embeddingAllOrNone("jobs_embedding_all_or_none", table),
    unique("external_source_external_id_unique").on(
      table.externalSource,
      table.externalId,
    ),
    index("jobs_open_board_id_idx")
      .on(table.boardId)
      .where(isNull(table.closedAt)),
    check(
      "salary_min_positive",
      sql`${table.salaryMin} IS NULL OR ${table.salaryMin} > 0`,
    ),
    check(
      "salary_max_more_than_min",
      sql`${table.salaryMin} <= ${table.salaryMax}`,
    ),
    check(
      "salary_currency_if_salary_min_or_max",
      sql`(${table.salaryMin} IS NULL AND ${table.salaryMax} IS NULL) OR ${table.salaryCurrency} IS NOT NULL`,
    ),
    check(
      "salary_period_if_salary_min_or_max",
      sql`(${table.salaryMin} IS NULL AND ${table.salaryMax} IS NULL) OR ${table.salaryPeriod} IS NOT NULL`,
    ),
  ],
);

export type Job = typeof jobs.$inferSelect;
export type JobWithoutEmbedding = Omit<Job, keyof typeof embeddingFields>;
