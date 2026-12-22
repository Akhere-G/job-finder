import { lt } from "drizzle-orm";
import { userActivityDays } from "@/db/activity-schema";
import type { Database } from "@/db/types";

export const ACTIVITY_RETENTION_DAYS = 90;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const DAY_LENGTH = "YYYY-MM-DD".length;

function oldestKeptDay(now: Date): string {
  const cutoff = new Date(
    now.getTime() - ACTIVITY_RETENTION_DAYS * MILLISECONDS_PER_DAY,
  );
  return cutoff.toISOString().slice(0, DAY_LENGTH);
}

export async function pruneActivityDays(
  db: Database,
  now: Date,
): Promise<number> {
  const deleted = await db
    .delete(userActivityDays)
    .where(lt(userActivityDays.day, oldestKeptDay(now)))
    .returning({ day: userActivityDays.day });
  return deleted.length;
}
