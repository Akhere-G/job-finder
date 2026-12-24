import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  NotificationPublishError,
  reconcileNotifications,
} from "../../../lib/workflow/reconcile-notifications";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  createDigestSearch,
  createDigestUser,
  insertScheduledRun,
  recordNotification,
} from "../db/digest-fixtures";
import { insertRun } from "../db/search-run-fixtures";

const RUN_DATE = "2026-12-23";
const PREVIOUS_DATE = "2026-12-22";
const COMPLETED_AT = new Date("2026-12-23T05:30:00.000Z");

function publisher(failFor: string[] = []) {
  return vi.fn(async (searchRunId: string) => {
    if (failFor.includes(searchRunId)) throw new Error("SQS unavailable");
  });
}

describe("reconcileNotifications", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("re-publishes only the day's eligible scheduled runs that have no notification yet", async () => {
    const lost = await createDigestSearch();
    const lostRun = await insertScheduledRun(
      lost.id,
      RUN_DATE,
      [],
      COMPLETED_AT,
    );

    const delivered = await createDigestSearch();
    const deliveredRun = await insertScheduledRun(
      delivered.id,
      RUN_DATE,
      [],
      COMPLETED_AT,
    );
    await recordNotification(delivered, RUN_DATE, [], deliveredRun.id);

    const yesterday = await createDigestSearch();
    await insertScheduledRun(yesterday.id, PREVIOUS_DATE, [], COMPLETED_AT);

    const alertsOff = await createDigestSearch({ alertsEnabled: false });
    await insertScheduledRun(alertsOff.id, RUN_DATE, [], COMPLETED_AT);

    const optedOutUser = await createDigestUser({ emailDigestsEnabled: false });
    const optedOut = await createDigestSearch({ userId: optedOutUser.id });
    await insertScheduledRun(optedOut.id, RUN_DATE, [], COMPLETED_AT);

    const replaced = await createDigestSearch();
    const staleRun = await insertScheduledRun(
      replaced.id,
      RUN_DATE,
      [],
      COMPLETED_AT,
    );
    await insertScheduledRun(replaced.id, "2026-12-24", [], COMPLETED_AT);

    const paused = await createDigestSearch({ status: "paused" });
    await insertScheduledRun(paused.id, RUN_DATE, [], COMPLETED_AT);

    const onDemand = await createDigestSearch();
    await insertRun(onDemand.id, {
      status: "complete",
      completedAt: COMPLETED_AT,
    });

    const publish = publisher();
    const result = await reconcileNotifications(
      { db: testDb, publishDigestRequest: publish },
      { runDate: RUN_DATE },
    );

    expect(result).toEqual({ republished: 1 });
    expect(publish.mock.calls).toEqual([[lostRun.id]]);
    expect(publish).not.toHaveBeenCalledWith(staleRun.id);
  });

  it("tries every run and then fails when a publish fails", async () => {
    const first = await createDigestSearch();
    const firstRun = await insertScheduledRun(
      first.id,
      RUN_DATE,
      [],
      COMPLETED_AT,
    );
    const second = await createDigestSearch();
    const secondRun = await insertScheduledRun(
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
