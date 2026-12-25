import { eq } from "drizzle-orm";
import { applications } from "../../../db/application-schema";
import { users } from "../../../db/auth-schema";
import { dailyMatches, matchRuns } from "../../../db/daily-match-schema";
import {
  notificationJobs,
  notifications,
} from "../../../db/notification-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { accountFactories } from "./account-factories";
import { testDb } from "./index";
import {
  createBoard,
  createSavedSearch,
  insertMatch,
  insertRun,
} from "./search-run-fixtures";

const accounts = accountFactories(testDb);
const TOP_SCORE = 90;

export async function createDigestUser(
  overrides: Partial<typeof users.$inferInsert> = {},
) {
  const user = await accounts.users.create({
    emailVerified: true,
    emailDigestsEnabled: true,
    ...overrides,
  });
  if (!user.id) throw new Error("User was not created");
  return { ...user, id: user.id };
}

export async function createDigestSearch(
  overrides: Partial<typeof savedSearches.$inferInsert> = {},
) {
  const userId = overrides.userId ?? (await createDigestUser()).id;
  const search = await createSavedSearch({
    alertsEnabled: true,
    ...overrides,
    userId,
  });
  return { ...search, userId };
}

export async function insertScheduledRun(
  savedSearchId: string,
  runDate: string,
  jobIds: string[],
  completedAt: Date,
) {
  const run = await insertRun(savedSearchId, {
    trigger: "scheduled",
    idempotencyKey: `scheduled:${savedSearchId}:${runDate}`,
    runDate,
    status: "complete",
    requestedAt: completedAt,
    completedAt,
    resultCount: jobIds.length,
  });
  for (let index = 0; index < jobIds.length; index++) {
    await insertMatch(run.id, jobIds[index], { rank: index + 1 });
  }
  await testDb
    .update(savedSearches)
    .set({ latestSearchRunId: run.id })
    .where(eq(savedSearches.id, savedSearchId));
  return run;
}

export async function createBoardFetchedAt(fetchedAt: Date) {
  return createBoard(fetchedAt);
}

export async function insertDailyMatchRun(
  userId: string,
  runDate: string,
  jobIds: string[],
  completedAt: Date,
  overrides: Partial<typeof matchRuns.$inferInsert> = {},
) {
  const [run] = await testDb
    .insert(matchRuns)
    .values({
      userId,
      runDate,
      status: "complete",
      profileVersion: 1,
      requestedAt: completedAt,
      completedAt,
      resultCount: jobIds.length,
      ...overrides,
    })
    .returning();
  for (let index = 0; index < jobIds.length; index++) {
    await testDb.insert(dailyMatches).values({
      userId,
      jobId: jobIds[index],
      matchRunId: run.id,
      matchedOn: runDate,
      score: TOP_SCORE - index,
      verdict: "strong_match",
      scoringVersion: "rules-v3",
    });
  }
  return run;
}

export async function recordNotification(
  userId: string,
  digestDate: string,
  jobIds: string[],
  matchRunId: string | null = null,
) {
  const [notification] = await testDb
    .insert(notifications)
    .values({ userId, matchRunId, digestDate })
    .returning();
  for (const jobId of jobIds) {
    await testDb
      .insert(notificationJobs)
      .values({ notificationId: notification.id, jobId });
  }
  return notification;
}

export async function recordApplication(
  userId: string,
  jobId: string,
  overrides: Partial<typeof applications.$inferInsert> = {},
) {
  await testDb.insert(applications).values({
    userId,
    jobId,
    statusChangedAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  });
}
