import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  boolean,
  char,
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth-schema";
import { auditFields } from "./audit-schema";
import {
  companySizeBandEnum,
  employerSectorEnum,
  employmentTypeEnum,
  salaryPeriodEnum,
  workModeEnum,
} from "./enums";
import { COMPANY_VALUE_KEYS } from "../lib/domain/company-value-preferences";
import { sqlNumber, sqlNumberList, sqlTextList } from "./sql-list";
import {
  EMBEDDING_HASH_LENGTH,
  embeddingAllOrNone,
  embeddingFields,
} from "./embedding-schema";
import {
  MAX_DISTANCE_MILES_OPTIONS,
  MAX_EXPERIENCE_COMPANY_LENGTH,
  MAX_EXPERIENCE_DESCRIPTION_LENGTH,
  MAX_EXPERIENCE_SKILLS,
  MAX_EXPERIENCE_TITLE_LENGTH,
  MAX_MINIMUM_PAY,
  MAX_PROFILE_EXPERIENCES,
  MAX_PROFILE_EXTRA_SKILLS,
  MAX_PROFILE_COMPANY_VALUES,
  MAX_PROFILE_PROJECTS,
  MAX_PROFILE_SECTORS,
  MAX_PROFILE_SKILLS,
  MAX_PROFILE_SUMMARY_LENGTH,
  MAX_PROFILE_YEARS_EXPERIENCE,
  MAX_PROJECT_DESCRIPTION_LENGTH,
  MAX_PROJECT_NAME_LENGTH,
  MAX_PROJECT_SKILLS,
  MAX_TARGET_ROLES,
  PROFILE_PAY_CURRENCIES,
  PROFILE_PAY_PERIODS,
} from "../lib/domain/profile-limits";

const PAY_COLUMN_COUNT = 3;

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
    targetRoles: text("target_roles")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    minimumPay: integer("minimum_pay"),
    payCurrency: text("pay_currency"),
    payPeriod: salaryPeriodEnum("pay_period"),
    homeTownKey: text("home_town_key"),
    maxDistanceMiles: smallint("max_distance_miles"),
    willingToRelocate: boolean("willing_to_relocate").notNull().default(false),
    workModes: workModeEnum("work_modes")
      .array()
      .notNull()
      .default(sql`'{}'::work_mode[]`),
    extraSkills: text("extra_skills")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    desiredSectors: employerSectorEnum("desired_sectors")
      .array()
      .notNull()
      .default(sql`'{}'::employer_sector[]`),
    unwantedSectors: employerSectorEnum("unwanted_sectors")
      .array()
      .notNull()
      .default(sql`'{}'::employer_sector[]`),
    companyValues: text("company_values")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    companySizes: companySizeBandEnum("company_sizes")
      .array()
      .notNull()
      .default(sql`'{}'::company_size_band[]`),
    needsVisaSponsorship: boolean("needs_visa_sponsorship")
      .notNull()
      .default(false),
    employmentTypes: employmentTypeEnum("employment_types")
      .array()
      .notNull()
      .default(sql`'{}'::employment_type[]`),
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
    check(
      "profiles_target_roles_count",
      sql`cardinality(${table.targetRoles}) <= ${sqlNumber(MAX_TARGET_ROLES)}`,
    ),
    check(
      "profiles_pay_all_or_none",
      sql`num_nonnulls(${table.minimumPay}, ${table.payCurrency}, ${table.payPeriod}) IN (0, ${sqlNumber(PAY_COLUMN_COUNT)})`,
    ),
    check(
      "profiles_minimum_pay_range",
      sql`${table.minimumPay} BETWEEN 1 AND ${sqlNumber(MAX_MINIMUM_PAY)}`,
    ),
    check(
      "profiles_pay_currency_allowed",
      sql`${table.payCurrency} IN (${sqlTextList(PROFILE_PAY_CURRENCIES)})`,
    ),
    check(
      "profiles_pay_period_allowed",
      sql`${table.payPeriod} IN (${sqlTextList(PROFILE_PAY_PERIODS)})`,
    ),
    check(
      "profiles_max_distance_allowed",
      sql`${table.maxDistanceMiles} IN (${sqlNumberList(MAX_DISTANCE_MILES_OPTIONS)})`,
    ),
    check(
      "profiles_work_modes_wanted",
      sql`NOT ('unspecified' = ANY(${table.workModes}))`,
    ),
    check(
      "profiles_extra_skills_count",
      sql`cardinality(${table.extraSkills}) <= ${sqlNumber(MAX_PROFILE_EXTRA_SKILLS)}`,
    ),
    check(
      "profiles_desired_sectors_count",
      sql`cardinality(${table.desiredSectors}) <= ${sqlNumber(MAX_PROFILE_SECTORS)}`,
    ),
    check(
      "profiles_unwanted_sectors_count",
      sql`cardinality(${table.unwantedSectors}) <= ${sqlNumber(MAX_PROFILE_SECTORS)}`,
    ),
    check(
      "profiles_sectors_disjoint",
      sql`NOT (${table.desiredSectors} && ${table.unwantedSectors})`,
    ),
    check(
      "profiles_company_values_allowed",
      sql`cardinality(${table.companyValues}) <= ${sqlNumber(MAX_PROFILE_COMPANY_VALUES)} AND ${table.companyValues} <@ ARRAY[${sqlTextList(COMPANY_VALUE_KEYS)}]::text[]`,
    ),
    check(
      "profiles_company_sizes_known",
      sql`NOT ('unknown' = ANY(${table.companySizes}))`,
    ),
    check(
      "profiles_employment_types_known",
      sql`NOT ('unknown' = ANY(${table.employmentTypes}))`,
    ),
    index("profiles_onboarded_at_idx").on(table.onboardedAt),
  ],
);

function firstOfMonth(column: AnyPgColumn) {
  return sql`extract(day from ${column}) = 1`;
}

export const profileExperiences = pgTable(
  "profile_experiences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    company: text("company"),
    description: text("description").notNull().default(""),
    startMonth: date("start_month").notNull(),
    endMonth: date("end_month"),
    isCurrent: boolean("is_current").notNull().default(false),
    skills: text("skills")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    position: smallint("position").notNull(),
    ...auditFields,
  },
  (table) => [
    unique("profile_experiences_user_id_position_unique").on(
      table.userId,
      table.position,
    ),
    check(
      "profile_experiences_position_range",
      sql`${table.position} BETWEEN 0 AND ${sqlNumber(MAX_PROFILE_EXPERIENCES - 1)}`,
    ),
    check(
      "profile_experiences_title_length",
      sql`char_length(${table.title}) BETWEEN 1 AND ${sqlNumber(MAX_EXPERIENCE_TITLE_LENGTH)}`,
    ),
    check(
      "profile_experiences_company_length",
      sql`char_length(${table.company}) BETWEEN 1 AND ${sqlNumber(MAX_EXPERIENCE_COMPANY_LENGTH)}`,
    ),
    check(
      "profile_experiences_description_length",
      sql`char_length(${table.description}) <= ${sqlNumber(MAX_EXPERIENCE_DESCRIPTION_LENGTH)}`,
    ),
    check(
      "profile_experiences_skills_count",
      sql`cardinality(${table.skills}) <= ${sqlNumber(MAX_EXPERIENCE_SKILLS)}`,
    ),
    check("profile_experiences_start_month", firstOfMonth(table.startMonth)),
    check("profile_experiences_end_month", firstOfMonth(table.endMonth)),
    check(
      "profile_experiences_end_or_current",
      sql`(${table.isCurrent} AND ${table.endMonth} IS NULL) OR (NOT ${table.isCurrent} AND ${table.endMonth} IS NOT NULL)`,
    ),
    check(
      "profile_experiences_end_after_start",
      sql`${table.endMonth} >= ${table.startMonth}`,
    ),
  ],
);

export const profileProjects = pgTable(
  "profile_projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    skills: text("skills")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    position: smallint("position").notNull(),
    ...auditFields,
  },
  (table) => [
    unique("profile_projects_user_id_position_unique").on(
      table.userId,
      table.position,
    ),
    check(
      "profile_projects_position_range",
      sql`${table.position} BETWEEN 0 AND ${sqlNumber(MAX_PROFILE_PROJECTS - 1)}`,
    ),
    check(
      "profile_projects_name_length",
      sql`char_length(${table.name}) BETWEEN 1 AND ${sqlNumber(MAX_PROJECT_NAME_LENGTH)}`,
    ),
    check(
      "profile_projects_description_length",
      sql`char_length(${table.description}) <= ${sqlNumber(MAX_PROJECT_DESCRIPTION_LENGTH)}`,
    ),
    check(
      "profile_projects_skills_count",
      sql`cardinality(${table.skills}) <= ${sqlNumber(MAX_PROJECT_SKILLS)}`,
    ),
  ],
);

export type ProfileExperience = typeof profileExperiences.$inferSelect;
export type ProfileProject = typeof profileProjects.$inferSelect;

export type Profile = typeof profiles.$inferSelect;
