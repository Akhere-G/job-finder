import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth-schema";
import {
  matchRunStatusEnum,
  matchVerdictEnum,
  scoringMethodEnum,
} from "./enums";
import { jobs } from "./job-schema";
import { sqlNumber } from "./sql-list";
import { MAX_SCORE, MIN_SCORE } from "../lib/domain/score-range";

export const matchRuns = pgTable(
  "match_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    runDate: date("run_date").notNull(),
    status: matchRunStatusEnum("status").notNull().default("pending"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    profileVersion: integer("profile_version").notNull(),
    scoringMethod: scoringMethodEnum("scoring_method"),
    scoringVersion: text("scoring_version"),
    candidateCount: integer("candidate_count"),
    resultCount: integer("result_count"),
    errorCode: text("error_code"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    unique("match_runs_user_id_run_date_unique").on(
      table.userId,
      table.runDate,
    ),
    index("match_runs_run_date_idx").on(table.runDate),
    index("match_runs_open_lease_idx")
      .on(table.status, table.leaseExpiresAt)
      .where(sql`${table.status} IN ('pending', 'running')`),
    check(
      "match_runs_profile_version_positive",
      sql`${table.profileVersion} >= 1`,
    ),
  ],
);

export const dailyMatches = pgTable(
  "daily_matches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "restrict" }),
    matchRunId: uuid("match_run_id")
      .notNull()
      .references(() => matchRuns.id, { onDelete: "cascade" }),
    matchedOn: date("matched_on").notNull(),
    score: smallint("score").notNull(),
    verdict: matchVerdictEnum("verdict").notNull(),
    badges: jsonb("badges")
      .notNull()
      .default(sql`'[]'::jsonb`),
    reasons: jsonb("reasons")
      .notNull()
      .default(sql`'[]'::jsonb`),
    scoringVersion: text("scoring_version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("daily_matches_user_id_job_id_unique").on(table.userId, table.jobId),
    index("daily_matches_user_id_matched_on_idx").on(
      table.userId,
      table.matchedOn.desc(),
    ),
    index("daily_matches_match_run_id_idx").on(table.matchRunId),
    index("daily_matches_job_id_idx").on(table.jobId),
    check(
      "daily_matches_score_range",
      sql`${table.score} BETWEEN ${sqlNumber(MIN_SCORE)} AND ${sqlNumber(MAX_SCORE)}`,
    ),
    check(
      "daily_matches_badges_array",
      sql`jsonb_typeof(${table.badges}) = 'array'`,
    ),
    check(
      "daily_matches_reasons_array",
      sql`jsonb_typeof(${table.reasons}) = 'array'`,
    ),
  ],
);

export type MatchRun = typeof matchRuns.$inferSelect;
export type DailyMatch = typeof dailyMatches.$inferSelect;
