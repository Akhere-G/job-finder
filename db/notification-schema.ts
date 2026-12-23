import {
  date,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth-schema";
import { auditFields } from "./audit-schema";
import { deliveryStatusEnum, notificationChannelEnum } from "./enums";
import { jobs } from "./job-schema";
import { savedSearches } from "./saved-search-schema";
import { searchRuns } from "./search-run-schema";

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    savedSearchId: uuid("saved_search_id")
      .notNull()
      .references(() => savedSearches.id, { onDelete: "cascade" }),
    searchRunId: uuid("search_run_id").references(() => searchRuns.id, {
      onDelete: "set null",
    }),
    digestDate: date("digest_date").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: auditFields.createdAt,
  },
  (table) => [
    unique("notifications_saved_search_id_digest_date_unique").on(
      table.savedSearchId,
      table.digestDate,
    ),
    index("notifications_user_id_idx").on(table.userId),
    index("notifications_search_run_id_idx").on(table.searchRunId),
  ],
);

export const notificationJobs = pgTable(
  "notification_jobs",
  {
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "restrict" }),
  },
  (table) => [
    primaryKey({ columns: [table.notificationId, table.jobId] }),
    index("notification_jobs_job_id_idx").on(table.jobId),
  ],
);

export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    channel: notificationChannelEnum("channel").notNull(),
    status: deliveryStatusEnum("status").notNull().default("pending"),
    attempts: smallint("attempts").notNull().default(0),
    providerMessageId: text("provider_message_id"),
    lastErrorCode: text("last_error_code"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    ...auditFields,
  },
  (table) => [
    unique("notification_deliveries_notification_id_channel_unique").on(
      table.notificationId,
      table.channel,
    ),
  ],
);

export type Notification = typeof notifications.$inferSelect;
export type NotificationDelivery = typeof notificationDeliveries.$inferSelect;
