import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { planDigestForRun } from "../../../lib/notifications/plan-digest";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  createBoardFetchedAt,
  createDigestSearch,
  createDigestUser,
  insertScheduledRun,
  recordApplication,
  recordNotification,
} from "../db/digest-fixtures";
import { createJob, MISSING_ID } from "../db/search-run-fixtures";

const FIRST_DAY = "2026-12-22";
const SECOND_DAY = "2026-12-23";
const FIRST_MORNING = new Date("2026-12-22T06:00:00.000Z");
const SECOND_MORNING = new Date("2026-12-23T06:00:00.000Z");
const FETCHED_BEFORE_SECOND_RUN = new Date("2026-12-23T05:10:00.000Z");

async function twoJobs() {
  const board = await createBoardFetchedAt(FETCHED_BEFORE_SECOND_RUN);
  const first = await createJob(board.id, { externalId: "first" });
  const second = await createJob(board.id, { externalId: "second" });
  return { board, first, second };
}

describe("planDigestForRun", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("sends only jobs not in an earlier digest for the same search across two days", async () => {
    const search = await createDigestSearch();
    const { board, first, second } = await twoJobs();
    const firstRun = await insertScheduledRun(
      search.id,
      FIRST_DAY,
      [first.id, second.id],
      FIRST_MORNING,
    );
    await recordNotification(
      search,
      FIRST_DAY,
      [first.id, second.id],
      firstRun.id,
    );
    const third = await createJob(board.id, { externalId: "third" });
    const secondRun = await insertScheduledRun(
      search.id,
      SECOND_DAY,
      [second.id, third.id, first.id],
      SECOND_MORNING,
    );

    expect(
      await planDigestForRun(testDb, secondRun.id, SECOND_MORNING),
    ).toEqual({
      kind: "digest",
      digestDate: SECOND_DAY,
      jobIds: [third.id],
    });
  });

  it("plans no digest when the second day has no new jobs", async () => {
    const search = await createDigestSearch();
    const { first, second } = await twoJobs();
    await recordNotification(search, FIRST_DAY, [first.id, second.id]);
    const secondRun = await insertScheduledRun(
      search.id,
      SECOND_DAY,
      [first.id, second.id],
      SECOND_MORNING,
    );

    expect(
      await planDigestForRun(testDb, secondRun.id, SECOND_MORNING),
    ).toEqual({
      kind: "empty",
    });
  });

  it("excludes only the owner's own dismissed and applied jobs", async () => {
    const search = await createDigestSearch();
    const otherUser = await createDigestUser();
    const { first, second } = await twoJobs();
    await recordApplication(search.userId, first.id, {
      reviewState: "dismissed",
    });
    await recordApplication(otherUser.id, second.id, { status: "applied" });
    const run = await insertScheduledRun(
      search.id,
      SECOND_DAY,
      [first.id, second.id],
      SECOND_MORNING,
    );

    expect(await planDigestForRun(testDb, run.id, SECOND_MORNING)).toEqual({
      kind: "digest",
      digestDate: SECOND_DAY,
      jobIds: [second.id],
    });
  });

  it("reads the account settings when checking eligibility", async () => {
    const user = await createDigestUser({ emailVerified: false });
    const search = await createDigestSearch({ userId: user.id });
    const { first } = await twoJobs();
    const run = await insertScheduledRun(
      search.id,
      SECOND_DAY,
      [first.id],
      SECOND_MORNING,
    );

    expect(await planDigestForRun(testDb, run.id, SECOND_MORNING)).toEqual({
      kind: "ineligible",
      reason: "email_not_verified",
    });
  });

  it("returns null for an unknown run", async () => {
    expect(
      await planDigestForRun(testDb, MISSING_ID, SECOND_MORNING),
    ).toBeNull();
  });
});
