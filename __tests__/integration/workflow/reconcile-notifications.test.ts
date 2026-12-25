import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  NotificationPublishError,
  reconcileNotifications,
} from "../../../lib/workflow/reconcile-notifications";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  createDigestUser,
  insertDailyMatchRun,
  recordNotification,
} from "../db/digest-fixtures";

const RUN_DATE = "2026-12-23";
const PREVIOUS_DATE = "2026-12-22";
const COMPLETED_AT = new Date("2026-12-23T05:30:00.000Z");

function publisher(failFor: string[] = []) {
  return vi.fn(async (matchRunId: string) => {
    if (failFor.includes(matchRunId)) throw new Error("SQS unavailable");
  });
}

describe("reconcileNotifications", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("re-publishes only the day's complete match runs of people who get digests and have no notification yet", async () => {
    const lost = await createDigestUser();
    const lostRun = await insertDailyMatchRun(
      lost.id,
      RUN_DATE,
      [],
      COMPLETED_AT,
    );

    const delivered = await createDigestUser();
    const deliveredRun = await insertDailyMatchRun(
      delivered.id,
      RUN_DATE,
      [],
      COMPLETED_AT,
    );
    await recordNotification(delivered.id, RUN_DATE, [], deliveredRun.id);

    const yesterday = await createDigestUser();
    await insertDailyMatchRun(yesterday.id, PREVIOUS_DATE, [], COMPLETED_AT);

    const optedOut = await createDigestUser({ emailDigestsEnabled: false });
    await insertDailyMatchRun(optedOut.id, RUN_DATE, [], COMPLETED_AT);

    const unverified = await createDigestUser({ emailVerified: false });
    await insertDailyMatchRun(unverified.id, RUN_DATE, [], COMPLETED_AT);

    const failed = await createDigestUser();
    await insertDailyMatchRun(failed.id, RUN_DATE, [], COMPLETED_AT, {
      status: "failed",
    });

    const publish = publisher();
    const result = await reconcileNotifications(
      { db: testDb, publishDigestRequest: publish },
      { runDate: RUN_DATE },
    );

    expect(result).toEqual({ republished: 1 });
    expect(publish.mock.calls).toEqual([[lostRun.id]]);
  });

  it("tries every run and then fails when a publish fails", async () => {
    const first = await createDigestUser();
    const firstRun = await insertDailyMatchRun(
      first.id,
      RUN_DATE,
      [],
      COMPLETED_AT,
    );
    const second = await createDigestUser();
    const secondRun = await insertDailyMatchRun(
      second.id,
      RUN_DATE,
      [],
      COMPLETED_AT,
    );
    const publish = publisher([firstRun.id]);

    await expect(
      reconcileNotifications(
        { db: testDb, publishDigestRequest: publish },
        { runDate: RUN_DATE },
      ),
    ).rejects.toBeInstanceOf(NotificationPublishError);

    expect(publish.mock.calls.map(([id]) => id).toSorted()).toEqual(
      [firstRun.id, secondRun.id].toSorted(),
    );
  });

  it("rejects an invalid run date", async () => {
    await expect(
      reconcileNotifications(
        { db: testDb, publishDigestRequest: publisher() },
        { runDate: "yesterday" },
      ),
    ).rejects.toThrow();
  });
});
