import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { users } from "../../../db/auth-schema";
import { jobs } from "../../../db/job-schema";
import {
  notificationDeliveries,
  notificationJobs,
  notifications,
} from "../../../db/notification-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { searchRuns } from "../../../db/search-run-schema";
import { accountFactories } from "./account-factories";
import {
  captureDatabaseError,
  FOREIGN_KEY_VIOLATION,
  UNIQUE_VIOLATION,
} from "./database-error";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "./index";
import { testFactories } from "./factories";
import { createSavedSearch, insertRun } from "./search-run-fixtures";

const DIGEST_DATE = "2026-12-23";
const NEXT_DIGEST_DATE = "2026-12-24";

const accounts = accountFactories(testDb);
const catalogue = testFactories(testDb);

async function createUserId(): Promise<string> {
  const user = await accounts.users.create();
  if (!user.id) throw new Error("User was not created");
  return user.id;
}

async function createJobId(): Promise<string> {
  const job = await catalogue.jobs.create();
  if (!job.id) throw new Error("Job was not created");
  return job.id;
}

async function createNotification(
  overrides: Partial<typeof notifications.$inferInsert> = {},
) {
  const userId = await createUserId();
  const search = await createSavedSearch({ userId });
  const [created] = await testDb
    .insert(notifications)
    .values({
      userId,
      savedSearchId: search.id,
      digestDate: DIGEST_DATE,
      ...overrides,
    })
    .returning();
  return created;
}

async function insertDelivery(notificationId: string) {
  const [created] = await testDb
    .insert(notificationDeliveries)
    .values({ notificationId, channel: "email" })
    .returning();
  return created;
}

describe("notification constraints", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("leaves email digests off for a new user", async () => {
    const userId = await createUserId();

    const [row] = await testDb
      .select({ emailDigestsEnabled: users.emailDigestsEnabled })
      .from(users)
      .where(eq(users.id, userId));

    expect(row.emailDigestsEnabled).toBe(false);
  });

  it("allows one digest per saved search per day", async () => {
    const first = await createNotification();
    const sameDay = {
      userId: first.userId,
      savedSearchId: first.savedSearchId,
      digestDate: DIGEST_DATE,
    };

    const error = await captureDatabaseError(
      testDb.insert(notifications).values(sameDay),
    );

    expect(error.code).toBe(UNIQUE_VIOLATION);
    await testDb
      .insert(notifications)
      .values({ ...sameDay, digestDate: NEXT_DIGEST_DATE });
  });

  it("allows one delivery per channel and starts it pending with no attempts", async () => {
    const notification = await createNotification();
    const delivery = await insertDelivery(notification.id);

    const error = await captureDatabaseError(insertDelivery(notification.id));

    expect(error.code).toBe(UNIQUE_VIOLATION);
    expect(delivery).toMatchObject({ status: "pending", attempts: 0 });
  });

  it("lists a job once per digest and keeps a job that a digest includes", async () => {
    const notification = await createNotification();
    const jobId = await createJobId();
    const row = { notificationId: notification.id, jobId };
    await testDb.insert(notificationJobs).values(row);

    const duplicate = await captureDatabaseError(
      testDb.insert(notificationJobs).values(row),
    );
    const removeJob = await captureDatabaseError(
      testDb.delete(jobs).where(eq(jobs.id, jobId)),
    );

    expect(duplicate.code).toBe(UNIQUE_VIOLATION);
    expect(removeJob.code).toBe(FOREIGN_KEY_VIOLATION);
  });

  it("removes a digest with its jobs and deliveries when the saved search is deleted", async () => {
    const notification = await createNotification();
    const jobId = await createJobId();
    await testDb
      .insert(notificationJobs)
      .values({ notificationId: notification.id, jobId });
    await insertDelivery(notification.id);

    await testDb
      .delete(savedSearches)
      .where(eq(savedSearches.id, notification.savedSearchId));

    expect(await testDb.select().from(notifications)).toEqual([]);
    expect(await testDb.select().from(notificationJobs)).toEqual([]);
    expect(await testDb.select().from(notificationDeliveries)).toEqual([]);
  });

  it("keeps a digest when the run it was built from is deleted", async () => {
    const notification = await createNotification();
    const run = await insertRun(notification.savedSearchId);
    await testDb
      .update(notifications)
      .set({ searchRunId: run.id })
      .where(eq(notifications.id, notification.id));

    await testDb.delete(searchRuns).where(eq(searchRuns.id, run.id));

    const [row] = await testDb
      .select()
      .from(notifications)
      .where(eq(notifications.id, notification.id));
    expect(row.searchRunId).toBeNull();
  });
});
