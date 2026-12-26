import { sql } from "drizzle-orm";
import {
  check,
  date,
  integer,
  pgTable,
  text,
  timestamp,
  boolean,
  unique,
  index,
  uuid,
} from "drizzle-orm/pg-core";
import {
  companySizeBandEnum,
  employerSectorEnum,
  fetchStatusEnum,
  providerEnum,
} from "./enums";
import { auditFields } from "./audit-schema";

export const RETIRED_BOARD_REASON = "retired";
export const EMPLOYER_REMOVAL_REASON = "removed_on_request";

export const employers = pgTable(
  "employers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    websiteUrl: text("website_url"),
    sector: employerSectorEnum("sector"),
    sizeBand: companySizeBandEnum("size_band").notNull().default("unknown"),
    visaSponsorListed: boolean("visa_sponsor_listed"),
    visaSponsorCheckedOn: date("visa_sponsor_checked_on", { mode: "string" }),
    ...auditFields,
  },
  (table) => [
    check(
      "employers_visa_sponsor_check_complete",
      sql`(${table.visaSponsorListed} IS NULL) = (${table.visaSponsorCheckedOn} IS NULL)`,
    ),
  ],
);

export const employerBoards = pgTable(
  "employer_boards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employerId: uuid("employer_id")
      .references(() => employers.id, {
        onDelete: "restrict",
      })
      .notNull(),
    provider: providerEnum("provider").notNull(),
    region: text("region").default("global").notNull(),
    boardToken: text("board_token").notNull(),
    active: boolean("active").default(true).notNull(),
    disabledReason: text("disabled_reason"),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    lastSuccessfulFetchAt: timestamp("last_successful_fetch_at", {
      withTimezone: true,
    }),
    lastFetchStatus: fetchStatusEnum("last_fetch_status"),
    lastFetchError: text("last_fetch_error"),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    fetchLeaseExpiresAt: timestamp("fetch_lease_expires_at", {
      withTimezone: true,
    }),
    fetchLeaseToken: uuid("fetch_lease_token"),
    ...auditFields,
  },
  (table) => [
    unique("employer_board_provider_region_board_token_unique").on(
      table.provider,
      table.region,
      table.boardToken,
    ),
    index("employer_board_employer_id_idx").on(table.employerId),
  ],
);

export type Employer = typeof employers.$inferSelect;
export type NewEmployer = typeof employers.$inferInsert;

export type EmployerBoard = typeof employerBoards.$inferSelect;
export type NewEmployerBoard = typeof employerBoards.$inferInsert;
