import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { users } from "../../../db/auth-schema";
import {
  notificationDeliveries,
  notificationJobs,
  notifications,
} from "../../../db/notification-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import {
  EmailSendError,
  type KeyedEmailMessage,
} from "../../../lib/email/send-email";
import {
  DigestDeliveryFailedError,
  processDigestRequest,
} from "../../../lib/notifications/deliver-digest";
import { readUnsubscribeToken } from "../../../lib/notifications/unsubscribe-token";
import { accountFactories } from "../db/account-factories";
import { emptyAuthTables, emptyTables, endConnection, testDb } from "../db";
import {
  createBoardFetchedAt,
  createDigestSearch,
  insertScheduledRun,
} from "../db/digest-fixtures";
import { createJob, MISSING_ID } from "../db/search-run-fixtures";

const RUN_DATE = "2026-12-23";
const NOW = new Date("2026-12-23T06:00:00.000Z");
const FETCHED_AT = new Date("2026-12-23T05:10:00.000Z");
const APP_URL = "https://buzzscout.example";
const UNSUBSCRIBE_SECRET = "u".repeat(40);
const PROVIDER_ID = "49a3999c-0ce1-4ea6-ab68-afcd6dc2e794";

function depsWith(
  deliver: (
    message: KeyedEmailMessage,
  ) => Promise<{ providerMessageId: string | null }>,
) {
  return {
    db: testDb,
    now: () => NOW,
    emailSender: { deliver: vi.fn(deliver) },
    links: { appUrl: APP_URL, unsubscribeSecret: UNSUBSCRIBE_SECRET },
  };
}

function accepted() {
  return depsWith(async () => ({ providerMessageId: PROVIDER_ID }));
}

async function eligibleRun() {
  const search = await createDigestSearch({ name: "Backend roles" });
  const board = await createBoardFetchedAt(FETCHED_AT);
  const job = await createJob(board.id, { title: "Backend Engineer" });
  const run = await insertScheduledRun(search.id, RUN_DATE, [job.id], NOW);
  return { search, job, run };
}

async function deliveriesOf(savedSearchId: string) {
  return testDb
    .select({
      status: notificationDeliveries.status,
      attempts: notificationDeliveries.attempts,
      providerMessageId: notificationDeliveries.providerMessageId,
      lastErrorCode: notificationDeliveries.lastErrorCode,
      sentAt: notificationDeliveries.sentAt,
      id: notificationDeliveries.id,
    })
    .from(notificationDeliveries)
    .innerJoin(
      notifications,
      eq(notifications.id, notificationDeliveries.notificationId),
    )
    .where(eq(notifications.savedSearchId, savedSearchId));
}

async function failureOf(promise: Promise<unknown>) {
  return promise.then(
    () => {
      throw new Error("Expected the delivery to fail");
    },
    (error: unknown) => error,
  );
}

describe("processDigestRequest", () => {
  beforeEach(async () => {
    await emptyAuthTables();
    await emptyTables();
    accountFactories.resetSequence();
  });
  afterAll(endConnection);

  it("records the digest, its jobs and the delivery, then sends one keyed email", async () => {
    const { search, job, run } = await eligibleRun();
    const deps = accepted();

    expect(await processDigestRequest(deps, run.id)).toEqual({
      status: "sent",
    });

    const [notification] = await testDb
      .select()
      .from(notifications)
      .where(eq(notifications.savedSearchId, search.id));
    expect(notification).toMatchObject({
      userId: search.userId,
      searchRunId: run.id,
      digestDate: RUN_DATE,
    });
    expect(
      await testDb
        .select({ jobId: notificationJobs.jobId })
        .from(notificationJobs),
    ).toEqual([{ jobId: job.id }]);
    const [delivery] = await deliveriesOf(search.id);
    expect(delivery).toMatchObject({
      status: "sent",
      attempts: 1,
      providerMessageId: PROVIDER_ID,
      sentAt: NOW,
    });

    const [message] = deps.emailSender.deliver.mock.calls[0];
    const [recipient] = await testDb
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, search.userId));
    expect(message.to).toBe(recipient.email);
    expect(message.idempotencyKey).toBe(`digest/${delivery.id}`);
    expect(message.subject).toBe("1 new role for Backend roles");
    expect(message.text).toContain("Backend Engineer");
    expect(message.text).toContain(`${APP_URL}/jobs/${job.id}`);
    const unsubscribeUrl = new URL(
      message.headers["List-Unsubscribe"].slice(1, -1),
    );
    expect(unsubscribeUrl.origin + unsubscribeUrl.pathname).toBe(
      `${APP_URL}/api/unsubscribe`,
    );
    expect(
      readUnsubscribeToken(
        UNSUBSCRIBE_SECRET,
        unsubscribeUrl.searchParams.get("token") ?? "",
      ),
    ).toBe(search.id);
  });

  it("sends one email when the same message is delivered twice", async () => {
    const { search, run } = await eligibleRun();
    const deps = accepted();

    await processDigestRequest(deps, run.id);
    expect(await processDigestRequest(deps, run.id)).toEqual({
      status: "already_sent",
    });

    expect(deps.emailSender.deliver).toHaveBeenCalledTimes(1);
    expect(await deliveriesOf(search.id)).toHaveLength(1);
  });

  it("creates nothing and sends nothing when there are no new jobs", async () => {
    const search = await createDigestSearch();
    const run = await insertScheduledRun(search.id, RUN_DATE, [], NOW);
    const deps = accepted();

    expect(await processDigestRequest(deps, run.id)).toEqual({
      status: "empty",
    });

    expect(deps.emailSender.deliver).not.toHaveBeenCalled();
    expect(await testDb.select().from(notifications)).toEqual([]);
  });

  it("creates nothing for a search that opted out before the message was handled", async () => {
    const { search, run } = await eligibleRun();
    await testDb
      .update(savedSearches)
      .set({ alertsEnabled: false })
      .where(eq(savedSearches.id, search.id));
    const deps = accepted();

    expect(await processDigestRequest(deps, run.id)).toEqual({
      status: "ineligible",
      reason: "alerts_off",
    });
    expect(deps.emailSender.deliver).not.toHaveBeenCalled();
    expect(await testDb.select().from(notifications)).toEqual([]);
  });

  it("suppresses a recorded delivery when the user opts out between queueing and sending", async () => {
    const { search, run } = await eligibleRun();
    const failing = depsWith(async () => {
      throw new EmailSendError(
        "Email provider responded with status 503",
        "http_503",
      );
    });
    await failureOf(processDigestRequest(failing, run.id));
    await testDb
      .update(users)
      .set({ emailDigestsEnabled: false })
      .where(eq(users.id, search.userId));
    const deps = accepted();

    expect(await processDigestRequest(deps, run.id)).toEqual({
      status: "suppressed",
    });
    expect(deps.emailSender.deliver).not.toHaveBeenCalled();
    expect(await deliveriesOf(search.id)).toEqual([
      expect.objectContaining({
        status: "suppressed",
        lastErrorCode: "digests_off",
      }),
    ]);
  });

  it("retries a provider timeout after acceptance with the same key and body", async () => {
    const { search, run } = await eligibleRun();
    const deliver = vi
      .fn<
        (
          message: KeyedEmailMessage,
        ) => Promise<{ providerMessageId: string | null }>
      >()
      .mockRejectedValueOnce(
        new EmailSendError("Email request timed out", "timeout"),
      )
      .mockResolvedValueOnce({ providerMessageId: PROVIDER_ID });
    const deps = depsWith(deliver);

    const error = await failureOf(processDigestRequest(deps, run.id));
    expect(error).toBeInstanceOf(DigestDeliveryFailedError);
    expect(await deliveriesOf(search.id)).toEqual([
      expect.objectContaining({
        status: "failed",
        lastErrorCode: "timeout",
        attempts: 1,
      }),
    ]);

    expect(await processDigestRequest(deps, run.id)).toEqual({
      status: "sent",
    });

    expect(deliver).toHaveBeenCalledTimes(2);
    expect(deliver.mock.calls[1][0]).toEqual(deliver.mock.calls[0][0]);
    expect(await deliveriesOf(search.id)).toEqual([
      expect.objectContaining({
        status: "sent",
        attempts: 2,
        lastErrorCode: null,
        providerMessageId: PROVIDER_ID,
      }),
    ]);
  });

  it("records a provider error and fails so the queue retries", async () => {
    const { search, run } = await eligibleRun();
    const deps = depsWith(async () => {
      throw new EmailSendError(
        "Email provider responded with status 422",
        "http_422",
      );
    });

    const error = await failureOf(processDigestRequest(deps, run.id));

    expect(error).toMatchObject({ code: "http_422" });
    expect(await deliveriesOf(search.id)).toEqual([
      expect.objectContaining({ status: "failed", lastErrorCode: "http_422" }),
    ]);
  });

  it("reports a missing run", async () => {
    expect(await processDigestRequest(accepted(), MISSING_ID)).toEqual({
      status: "missing",
    });
  });
});
