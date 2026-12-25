import { sql } from "drizzle-orm";
import {
  char,
  check,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { EMBEDDING_HASH_LENGTH } from "./embedding-schema";
import { jobInsightExtractorEnum, seniorityEnum } from "./enums";
import { jobs } from "./job-schema";
import { sqlNumber } from "./sql-list";
import {
  MAX_INSIGHT_MIN_YEARS,
  MAX_INSIGHT_NICE_TO_HAVE_SKILLS,
  MAX_INSIGHT_REQUIRED_SKILLS,
  MAX_INSIGHT_REQUIREMENTS,
} from "../lib/domain/job-insight-limits";

export const jobInsights = pgTable(
  "job_insights",
  {
    jobId: uuid("job_id")
      .primaryKey()
      .references(() => jobs.id, { onDelete: "cascade" }),
    requiredSkills: text("required_skills")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    niceToHaveSkills: text("nice_to_have_skills")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    requirements: text("requirements")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    minYearsRequired: smallint("min_years_required"),
    seniorityHint: seniorityEnum("seniority_hint"),
    inputHash: char("input_hash", { length: EMBEDDING_HASH_LENGTH }).notNull(),
    extractor: jobInsightExtractorEnum("extractor").notNull(),
    extractedAt: timestamp("extracted_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      "job_insights_required_skills_count",
      sql`cardinality(${table.requiredSkills}) <= ${sqlNumber(MAX_INSIGHT_REQUIRED_SKILLS)}`,
    ),
    check(
      "job_insights_nice_to_have_skills_count",
      sql`cardinality(${table.niceToHaveSkills}) <= ${sqlNumber(MAX_INSIGHT_NICE_TO_HAVE_SKILLS)}`,
    ),
    check(
      "job_insights_requirements_count",
      sql`cardinality(${table.requirements}) <= ${sqlNumber(MAX_INSIGHT_REQUIREMENTS)}`,
    ),
    check(
      "job_insights_min_years_range",
      sql`${table.minYearsRequired} BETWEEN 0 AND ${sqlNumber(MAX_INSIGHT_MIN_YEARS)}`,
    ),
  ],
);

export type JobInsight = typeof jobInsights.$inferSelect;
