"use server";

import { db } from "@/db/client";
import { readProfileDetails } from "@/lib/accounts/read-profile-details";
import { getUser } from "@/lib/auth/session";
import {
  loadMatchDay,
  matchDaySchema,
  type DailyJob,
} from "@/lib/jobs/daily-jobs";

export async function loadMatchDayAction(
  matchedOn: unknown,
): Promise<DailyJob[] | null> {
  const day = matchDaySchema.safeParse(matchedOn);
  if (!day.success) return null;
  const user = await getUser();
  if (!user) return null;
  try {
    const stored = await readProfileDetails(db, user.id);
    if (!stored) return null;
    return await loadMatchDay(db, {
      userId: user.id,
      matchedOn: day.data,
      stored,
      now: new Date(),
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        code: "DAILY_JOBS_UNAVAILABLE",
        error: error instanceof Error ? error.name : "UnknownError",
      }),
    );
    return null;
  }
}
