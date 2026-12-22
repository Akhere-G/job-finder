import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import {
  scoringMethodEnum,
  searchRunStatusEnum,
  searchRunTriggerEnum,
} from "./enums";
import { MAX_SCORE, MIN_SCORE } from "../lib/domain/score-range";
import { jobs } from "./job-schema";
import { savedSearches } from "./saved-search-schema";

export const searchRuns = pgTable(
  "search_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    savedSearchId: uuid("saved_search_id")
      .notNull()
      .references(() => savedSearches.id, { onDelete: "cascade" }),
    trigger: searchRunTriggerEnum("trigger").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    runDate: date("run_date"),
    criteriaVersion: integer("criteria_version").notNull(),
    criteriaSnapshot: jsonb("criteria_snapshot").notNull(),
    profileVersion: integer("profile_version"),
    scoringMethod: scoringMethodEnum("scoring_method"),
    scoringVersion: text("scoring_version"),
    status: searchRunStatusEnum("status").notNull().default("pending"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    candidateCount: integer("candidate_count"),
    resultCount: integer("result_count"),
    partialCoverage: boolean("partial_coverage").notNull().default(false),
    errorCode: text("error_code"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("search_runs_saved_search_id_requested_at_idx").on(
      table.savedSearchId,
      table.requestedAt.desc().nullsFirst(),
    ),
    index("search_runs_requested_at_idx").on(table.requestedAt),
    index("search_runs_open_lease_idx")
      .on(table.status, table.leaseExpiresAt)
      .where(sql`${table.status} IN ('pending', 'running')`),
  ],
);

export const jobMatches = pgTable(
  "job_matches",
  {
    searchRunId: uuid("search_run_id")
      .notNull()
      .references(() => searchRuns.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "restrict" }),
    rank: smallint("rank").notNull(),
    finalScore: smallint("final_score").notNull(),
    scoreBreakdown: jsonb("score_breakdown"),
    reasons: text("reasons").array().notNull(),
    missingInformation: text("missing_information").array().notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.searchRunId, table.jobId] }),
    unique("job_matches_search_run_id_rank_unique").on(
      table.searchRunId,
      table.rank,
    ),
    index("job_matches_job_id_idx").on(table.jobId),
    check("job_matches_rank_positive", sql`${table.rank} >= 1`),
    check(
      "job_matches_final_score_range",
      sql`${table.finalScore} BETWEEN ${sql.raw(String(MIN_SCORE))} AND ${sql.raw(String(MAX_SCORE))}`,
    ),
  ],
);

export type SearchRun = typeof searchRuns.$inferSelect;
