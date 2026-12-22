import { date, index, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth-schema";

export const userActivityDays = pgTable(
  "user_activity_days",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.day] }),
    index("user_activity_days_day_idx").on(table.day),
  ],
);
