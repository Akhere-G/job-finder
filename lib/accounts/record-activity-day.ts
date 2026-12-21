import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { userActivityDays, type relations } from "@/db/schema";

const ISO_DATE_LENGTH = "YYYY-MM-DD".length;

export async function recordActivityDay(
  db: NodePgDatabase<typeof relations>,
  userId: string,
  at: Date,
): Promise<void> {
  const day = at.toISOString().slice(0, ISO_DATE_LENGTH);
  await db
    .insert(userActivityDays)
    .values({ userId, day })
    .onConflictDoNothing();
}
