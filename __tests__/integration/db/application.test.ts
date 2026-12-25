import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { applications } from "../../../db/application-schema";
import { users } from "../../../db/auth-schema";
import { jobs } from "../../../db/job-schema";
import { accountFactories } from "./account-factories";
import {
  captureDatabaseError,
  FOREIGN_KEY_VIOLATION,
  UNIQUE_VIOLATION,
} from "./database-error";
import { testFactories } from "./factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "./index";

const INVALID_TEXT_REPRESENTATION = "22P02";
const NOT_NULL_VIOLATION = "23502";
const APPLICATION_USER_FOREIGN_KEY = "applications_user_id_users_id_fkey";
const APPLICATION_JOB_FOREIGN_KEY = "applications_job_id_jobs_id_fkey";
const STATUS_CHANGED_AT = new Date("2026-12-21T12:00:00.000Z");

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

async function insertApplication(
  overrides: Partial<typeof applications.$inferInsert> = {},
) {
  const userId = overrides.userId ?? (await createUserId());
  const jobId = overrides.jobId ?? (await createJobId());
  const [created] = await testDb
    .insert(applications)
    .values({
      userId,
      jobId,
      statusChangedAt: STATUS_CHANGED_AT,
      ...overrides,
    })
    .returning();
  return created;
}

async function findApplicationsOf(userId: string) {
  return testDb
    .select()
    .from(applications)
    .where(eq(applications.userId, userId));
}

async function applicationIndexDefinitions(): Promise<string[]> {
  const result = await testDb.execute<{ indexdef: string }>(
    sql`SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'applications'`,
  );
  return result.rows.map((row) => row.indexdef);
}

describe("applications constraints", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  describe("defaults", () => {
    it("starts a record untracked and opened with no applied date", async () => {
      const created = await insertApplication();

      expect(created).toMatchObject({
        status: null,
        reviewState: "opened",
        appliedAt: null,
        statusChangedAt: STATUS_CHANGED_AT,
      });
      expect(created.createdAt).toBeInstanceOf(Date);
      expect(created.updatedAt).toBeInstanceOf(Date);
    });

    it("has no score, run or search columns", async () => {
      const result = await testDb.execute<{ column_name: string }>(
        sql`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'applications' ORDER BY column_name`,
      );

      expect(result.rows.map((row) => row.column_name)).toEqual([
        "applied_at",
        "created_at",
        "id",
        "job_id",
        "last_check_in_at",
        "review_state",
        "status",
        "status_changed_at",
        "updated_at",
        "user_id",
      ]);
    });

    it("requires a status change time", async () => {
      const userId = await createUserId();
      const jobId = await createJobId();

      const error = await captureDatabaseError(
        testDb.execute(sql`
          INSERT INTO applications (user_id, job_id)
          VALUES (${userId}, ${jobId})
        `),
      );

      expect(error).toMatchObject({ code: NOT_NULL_VIOLATION });
    });
  });

  describe("one record per user and job", () => {
    it("rejects a second record for the same user and job", async () => {
      const userId = await createUserId();
      const jobId = await createJobId();
      await insertApplication({ userId, jobId });

      const error = await captureDatabaseError(
        insertApplication({ userId, jobId }),
      );

      expect(error).toMatchObject({ code: UNIQUE_VIOLATION });
    });

    it("allows two users to keep a record of the same job", async () => {
      const jobId = await createJobId();

      await insertApplication({ jobId });
      await insertApplication({ jobId });

      const stored = await testDb.select().from(applications);
      expect(stored).toHaveLength(2);
    });

    it("allows one user to keep records of several jobs", async () => {
      const userId = await createUserId();

      await insertApplication({ userId });
      await insertApplication({ userId });

      expect(await findApplicationsOf(userId)).toHaveLength(2);
    });
  });

  describe("ownership", () => {
    it("rejects a record for a user that does not exist", async () => {
      const error = await captureDatabaseError(
        insertApplication({ userId: "00000000-0000-0000-0000-000000000000" }),
      );

      expect(error).toMatchObject({
        code: FOREIGN_KEY_VIOLATION,
        constraint: APPLICATION_USER_FOREIGN_KEY,
      });
    });

    it("deletes every record of a user when the user is deleted", async () => {
      const userId = await createUserId();
      await insertApplication({ userId });
      await insertApplication({ userId });
      const other = await insertApplication();

      await testDb.delete(users).where(eq(users.id, userId));

      expect(await findApplicationsOf(userId)).toEqual([]);
      expect(await findApplicationsOf(other.userId)).toHaveLength(1);
    });
  });

  describe("job", () => {
    it("rejects a record for a job that does not exist", async () => {
      const error = await captureDatabaseError(
        insertApplication({ jobId: "00000000-0000-0000-0000-000000000000" }),
      );

      expect(error).toMatchObject({
        code: FOREIGN_KEY_VIOLATION,
        constraint: APPLICATION_JOB_FOREIGN_KEY,
      });
    });

    it("refuses to delete a job that a user has a record of", async () => {
      const created = await insertApplication();

      const error = await captureDatabaseError(
        testDb.delete(jobs).where(eq(jobs.id, created.jobId)),
      );

      expect(error).toMatchObject({
        code: FOREIGN_KEY_VIOLATION,
        constraint: APPLICATION_JOB_FOREIGN_KEY,
      });
      expect(await findApplicationsOf(created.userId)).toHaveLength(1);
    });
  });

  describe("status and review state", () => {
    it.each([
      "saved",
      "applied",
      "interviewing",
      "withdrew",
      "rejected",
      "hired",
    ] as const)("accepts the %s status", async (status) => {
      const created = await insertApplication({ status });

      expect(created).toMatchObject({ status });
    });

    it.each(["opened", "dismissed"] as const)(
      "accepts the %s review state",
      async (reviewState) => {
        const created = await insertApplication({ reviewState });

        expect(created).toMatchObject({ reviewState });
      },
    );

    it("rejects a status outside the application statuses", async () => {
      const userId = await createUserId();
      const jobId = await createJobId();

      const error = await captureDatabaseError(
        testDb.execute(sql`
          INSERT INTO applications (user_id, job_id, status, status_changed_at)
          VALUES (${userId}, ${jobId}, 'not_applied', now())
        `),
      );

      expect(error).toMatchObject({ code: INVALID_TEXT_REPRESENTATION });
    });

    it("rejects a review state outside opened and dismissed", async () => {
      const userId = await createUserId();
      const jobId = await createJobId();

      const error = await captureDatabaseError(
        testDb.execute(sql`
          INSERT INTO applications (user_id, job_id, review_state, status_changed_at)
          VALUES (${userId}, ${jobId}, 'saved', now())
        `),
      );

      expect(error).toMatchObject({ code: INVALID_TEXT_REPRESENTATION });
    });
  });

  describe("indexes", () => {
    it("indexes tracked records by user and status", async () => {
      expect(await applicationIndexDefinitions()).toContainEqual(
        expect.stringMatching(
          /\(user_id, status\) WHERE \(status IS NOT NULL\)$/,
        ),
      );
    });

    it("indexes records by user, review state and newest update first", async () => {
      expect(await applicationIndexDefinitions()).toContainEqual(
        expect.stringMatching(/\(user_id, review_state, updated_at DESC\)$/),
      );
    });

    it("indexes records by job", async () => {
      expect(await applicationIndexDefinitions()).toContainEqual(
        expect.stringMatching(/\(job_id\)$/),
      );
    });

    it("keeps a unique index on user and job", async () => {
      expect(await applicationIndexDefinitions()).toContainEqual(
        expect.stringMatching(/UNIQUE INDEX .*\(user_id, job_id\)$/),
      );
    });
  });
});
