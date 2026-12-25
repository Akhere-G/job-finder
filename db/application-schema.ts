import { desc, isNotNull } from "drizzle-orm";
import { index, pgTable, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth-schema";
import { auditFields } from "./audit-schema";
import { applicationStatusEnum, reviewStateEnum } from "./enums";
import { jobs } from "./job-schema";

export const applications = pgTable(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "restrict" }),
    status: applicationStatusEnum("status"),
    reviewState: reviewStateEnum("review_state").notNull().default("opened"),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    statusChangedAt: timestamp("status_changed_at", {
      withTimezone: true,
    }).notNull(),
    lastCheckInAt: timestamp("last_check_in_at", { withTimezone: true }),
    ...auditFields,
  },
  (table) => [
    unique("applications_user_id_job_id_unique").on(table.userId, table.jobId),
    index("applications_user_id_status_idx")
      .on(table.userId, table.status)
      .where(isNotNull(table.status)),
    index("applications_user_id_review_state_updated_at_idx").on(
      table.userId,
      table.reviewState,
      desc(table.updatedAt),
    ),
    index("applications_job_id_idx").on(table.jobId),
  ],
);

export type Application = typeof applications.$inferSelect;
