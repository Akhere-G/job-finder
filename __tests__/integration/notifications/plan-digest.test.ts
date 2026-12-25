import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { planDigestForRun } from "../../../lib/notifications/plan-digest";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  createBoardFetchedAt,
  createDigestUser,
  insertDailyMatchRun,
  recordApplication,
  recordNotification,
} from "../db/digest-fixtures";
import { createJob, MISSING_ID } from "../db/search-run-fixtures";

const FIRST_DAY = "2026-12-22";
const SECOND_DAY = "2026-12-23";
const FIRST_MORNING = new Date("2026-12-22T06:00:00.000Z");
const SECOND_MORNING = new Date("2026-12-23T06:00:00.000Z");
const FETCHED_BEFORE_SECOND_RUN = new Date("2026-12-23T05:10:00.000Z");

async function jobs(count: number) {
  const board = await createBoardFetchedAt(FETCHED_BEFORE_SECOND_RUN);
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const job = await createJob(board.id, { externalId: `plan-${index}` });
    ids.push(job.id);
  }
  return ids;
}

describe("planDigestForRun", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("plans today's matches only, in score order, leaving out earlier days", async () => {
    const user = await createDigestUser();
    const [yesterdays, best, second] = await jobs(3);
    await insertDailyMatchRun(user.id, FIRST_DAY, [yesterdays], FIRST_MORNING);
    const run = await insertDailyMatchRun(
      user.id,
      SECOND_DAY,
      [best, second],
      SECOND_MORNING,
    );

    expect(await planDigestForRun(testDb, run.id, SECOND_MORNING)).toEqual({
      kind: "digest",
      digestDate: SECOND_DAY,
      jobIds: [best, second],
    });
  });

  it("plans no digest when every match of the day was already sent", async () => {
    const user = await createDigestUser();
    const [first] = await jobs(1);
    await recordNotification(user.id, FIRST_DAY, [first]);
    const run = await insertDailyMatchRun(
      user.id,
      SECOND_DAY,
      [first],
      SECOND_MORNING,
    );

    expect(await planDigestForRun(testDb, run.id, SECOND_MORNING)).toEqual({
      kind: "empty",
    });
  });

  it("plans no digest when the day has no matches", async () => {
    const user = await createDigestUser();
    const run = await insertDailyMatchRun(
      user.id,
      SECOND_DAY,
      [],
      SECOND_MORNING,
    );

    expect(await planDigestForRun(testDb, run.id, SECOND_MORNING)).toEqual({
      kind: "empty",
    });
  });

  it("leaves out the person's own dismissed and applied jobs only", async () => {
    const user = await createDigestUser();
    const otherUser = await createDigestUser();
    const [dismissed, applied, kept] = await jobs(3);
    await recordApplication(user.id, dismissed, { reviewState: "dismissed" });
    await recordApplication(user.id, applied, { status: "applied" });
    await recordApplication(otherUser.id, kept, { status: "applied" });
    const run = await insertDailyMatchRun(
      user.id,
      SECOND_DAY,
      [dismissed, applied, kept],
      SECOND_MORNING,
    );

    expect(await planDigestForRun(testDb, run.id, SECOND_MORNING)).toEqual({
      kind: "digest",
      digestDate: SECOND_DAY,
      jobIds: [kept],
    });
  });

  it.each([
    ["digests_off", { emailDigestsEnabled: false }],
    ["email_not_verified", { emailVerified: false }],
  ] as const)(
    "reads the account settings when checking eligibility (%s)",
    async (reason, overrides) => {
      const user = await createDigestUser(overrides);
      const [first] = await jobs(1);
      const run = await insertDailyMatchRun(
        user.id,
        SECOND_DAY,
        [first],
        SECOND_MORNING,
      );

      expect(await planDigestForRun(testDb, run.id, SECOND_MORNING)).toEqual({
        kind: "ineligible",
        reason,
      });
    },
  );

  it("returns null for an unknown run", async () => {
    expect(
      await planDigestForRun(testDb, MISSING_ID, SECOND_MORNING),
    ).toBeNull();
  });
});
