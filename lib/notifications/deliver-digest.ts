import { and, asc, desc, eq } from "drizzle-orm";
import {
  dailyMatches,
  employerBoards,
  employers,
  jobs,
  matchRuns,
  notificationDeliveries,
  notificationJobs,
  notifications,
  users,
} from "@/db/schema";
import type { Database, Transaction } from "@/db/types";
import {
  findDigestIneligibility,
  planDigest,
  type DigestIneligibleReason,
} from "@/lib/domain/digest-selection";
import {
  EmailSendError,
  type EmailSender,
  type KeyedEmailMessage,
} from "@/lib/email/send-email";
import { digestEmail } from "./digest-email";
import { loadDigestRunContext } from "./plan-digest";
import { createUnsubscribeToken } from "./unsubscribe-token";

const EMAIL_CHANNEL = "email";
const IDEMPOTENCY_KEY_PREFIX = "digest/";
const UNEXPECTED_ERROR_CODE = "unexpected";
const RUN_DELETED_REASON = "run_deleted";

export type DigestDeliveryDeps = {
  db: Database;
  now: () => Date;
  emailSender: Pick<EmailSender, "deliver">;
  links: { appUrl: string; unsubscribeSecret: string };
};

export type DigestOutcome =
  | { status: "missing" }
  | { status: "empty" }
  | { status: "ineligible"; reason: DigestIneligibleReason }
  | { status: "sent" }
  | { status: "already_sent" }
  | { status: "suppressed" };

export class DigestDeliveryFailedError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(`Digest delivery failed with ${code}`);
    this.name = "DigestDeliveryFailedError";
    this.code = code;
  }
}

type RecordedDigest =
  | { kind: "recorded"; notificationId: string }
  | Exclude<DigestOutcome, { status: "sent" | "already_sent" | "suppressed" }>;

type PreparedSend =
  | { kind: "send"; deliveryId: string; message: KeyedEmailMessage }
  | { kind: "done"; outcome: DigestOutcome };

async function lockMatchRun(
  tx: Transaction,
  matchRunId: string,
): Promise<boolean> {
  const [run] = await tx
    .select({ id: matchRuns.id })
    .from(matchRuns)
    .where(eq(matchRuns.id, matchRunId))
    .for("update");
  return run !== undefined;
}

async function findNotificationId(
  tx: Transaction,
  userId: string,
  digestDate: string,
): Promise<string | null> {
  const [found] = await tx
    .select({ id: notifications.id })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.digestDate, digestDate),
      ),
    );
  return found?.id ?? null;
}

async function insertDigest(
  tx: Transaction,
  row: {
    userId: string;
    matchRunId: string;
    digestDate: string;
    jobIds: string[];
  },
  now: Date,
): Promise<string> {
  const [notification] = await tx
    .insert(notifications)
    .values({
      userId: row.userId,
      matchRunId: row.matchRunId,
      digestDate: row.digestDate,
      createdAt: now,
    })
    .returning({ id: notifications.id });
  const jobRows: { notificationId: string; jobId: string }[] = [];
  for (const jobId of row.jobIds) {
    jobRows.push({ notificationId: notification.id, jobId });
  }
  await tx.insert(notificationJobs).values(jobRows);
  await tx.insert(notificationDeliveries).values({
    notificationId: notification.id,
    channel: EMAIL_CHANNEL,
    createdAt: now,
    updatedAt: now,
  });
  return notification.id;
}

async function recordDigest(
  db: Database,
  matchRunId: string,
  now: Date,
): Promise<RecordedDigest> {
  return db.transaction(async (tx) => {
    if (!(await lockMatchRun(tx, matchRunId))) {
      return { status: "missing" };
    }
    const context = await loadDigestRunContext(tx, matchRunId);
    if (!context) return { status: "missing" };
    const existingId = await findNotificationId(
      tx,
      context.userId,
      context.run.runDate,
    );
    if (existingId) return { kind: "recorded", notificationId: existingId };

    const plan = planDigest(context, now);
    if (plan.kind === "ineligible") {
      return { status: "ineligible", reason: plan.reason };
    }
    if (plan.kind === "empty") return { status: "empty" };
    const notificationId = await insertDigest(
      tx,
      {
        userId: context.userId,
        matchRunId,
        digestDate: plan.digestDate,
        jobIds: plan.jobIds,
      },
      now,
    );
    return { kind: "recorded", notificationId };
  });
}

async function lockDelivery(tx: Transaction, notificationId: string) {
  const [delivery] = await tx
    .select({
      id: notificationDeliveries.id,
      status: notificationDeliveries.status,
      attempts: notificationDeliveries.attempts,
      matchRunId: notifications.matchRunId,
      userId: notifications.userId,
    })
    .from(notificationDeliveries)
    .innerJoin(
      notifications,
      eq(notifications.id, notificationDeliveries.notificationId),
    )
    .where(
      and(
        eq(notificationDeliveries.notificationId, notificationId),
        eq(notificationDeliveries.channel, EMAIL_CHANNEL),
      ),
    )
    .for("update", { of: notificationDeliveries });
  return delivery;
}

async function updateDelivery(
  db: Database | Transaction,
  deliveryId: string,
  change: Partial<typeof notificationDeliveries.$inferInsert>,
  now: Date,
): Promise<void> {
  await db
    .update(notificationDeliveries)
    .set({ ...change, updatedAt: now })
    .where(eq(notificationDeliveries.id, deliveryId));
}

async function ineligibilityOf(
  tx: Transaction,
  matchRunId: string | null,
  now: Date,
): Promise<string | null> {
  if (!matchRunId) return RUN_DELETED_REASON;
  const context = await loadDigestRunContext(tx, matchRunId);
  if (!context) return RUN_DELETED_REASON;
  return findDigestIneligibility(context, now);
}

async function readDigestJobs(
  tx: Transaction,
  notificationId: string,
  userId: string,
) {
  return tx
    .select({
      jobId: jobs.id,
      title: jobs.title,
      employerName: employers.name,
    })
    .from(notificationJobs)
    .innerJoin(jobs, eq(jobs.id, notificationJobs.jobId))
    .innerJoin(employerBoards, eq(employerBoards.id, jobs.boardId))
    .innerJoin(employers, eq(employers.id, employerBoards.employerId))
    .leftJoin(
      dailyMatches,
      and(
        eq(dailyMatches.jobId, notificationJobs.jobId),
        eq(dailyMatches.userId, userId),
      ),
    )
    .where(eq(notificationJobs.notificationId, notificationId))
    .orderBy(desc(dailyMatches.score), asc(jobs.id));
}

async function readRecipient(tx: Transaction, userId: string) {
  const [recipient] = await tx
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId));
  return recipient;
}

function appLink(appUrl: string, path: string): string {
  return new URL(path, appUrl).toString();
}

function unsubscribeLink(
  links: DigestDeliveryDeps["links"],
  userId: string,
): string {
  const url = new URL("/api/unsubscribe", links.appUrl);
  url.searchParams.set(
    "token",
    createUnsubscribeToken(links.unsubscribeSecret, userId),
  );
  return url.toString();
}

async function buildMessage(
  tx: Transaction,
  links: DigestDeliveryDeps["links"],
  delivery: { id: string; userId: string },
  notificationId: string,
): Promise<KeyedEmailMessage> {
  const recipient = await readRecipient(tx, delivery.userId);
  const digestJobs = await readDigestJobs(tx, notificationId, delivery.userId);
  const emailJobs = [];
  for (const job of digestJobs) {
    emailJobs.push({
      title: job.title,
      employerName: job.employerName,
      url: appLink(links.appUrl, `/jobs/${job.jobId}`),
    });
  }
  const unsubscribeUrl = unsubscribeLink(links, delivery.userId);
  const content = digestEmail({
    jobs: emailJobs,
    jobsUrl: appLink(links.appUrl, "/jobs"),
    settingsUrl: appLink(links.appUrl, "/settings"),
    unsubscribeUrl,
  });
  return {
    to: recipient.email,
    ...content,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
    idempotencyKey: `${IDEMPOTENCY_KEY_PREFIX}${delivery.id}`,
  };
}

async function prepareSend(
  deps: DigestDeliveryDeps,
  notificationId: string,
): Promise<PreparedSend> {
  const now = deps.now();
  return deps.db.transaction(async (tx) => {
    const delivery = await lockDelivery(tx, notificationId);
    if (!delivery) return { kind: "done", outcome: { status: "missing" } };
    if (delivery.status === "sent") {
      return { kind: "done", outcome: { status: "already_sent" } };
    }
    if (delivery.status === "suppressed") {
      return { kind: "done", outcome: { status: "suppressed" } };
    }

    const reason = await ineligibilityOf(tx, delivery.matchRunId, now);
    if (reason) {
      await updateDelivery(
        tx,
        delivery.id,
        { status: "suppressed", lastErrorCode: reason },
        now,
      );
      return { kind: "done", outcome: { status: "suppressed" } };
    }

    const message = await buildMessage(
      tx,
      deps.links,
      delivery,
      notificationId,
    );
    await updateDelivery(
      tx,
      delivery.id,
      { attempts: delivery.attempts + 1 },
      now,
    );
    return { kind: "send", deliveryId: delivery.id, message };
  });
}

function errorCodeOf(error: unknown): string {
  return error instanceof EmailSendError ? error.code : UNEXPECTED_ERROR_CODE;
}

async function sendPrepared(
  deps: DigestDeliveryDeps,
  { deliveryId, message }: { deliveryId: string; message: KeyedEmailMessage },
): Promise<DigestOutcome> {
  try {
    const { providerMessageId } = await deps.emailSender.deliver(message);
    const now = deps.now();
    await updateDelivery(
      deps.db,
      deliveryId,
      { status: "sent", sentAt: now, providerMessageId, lastErrorCode: null },
      now,
    );
    return { status: "sent" };
  } catch (error) {
    const code = errorCodeOf(error);
    await updateDelivery(
      deps.db,
      deliveryId,
      { status: "failed", lastErrorCode: code },
      deps.now(),
    );
    throw new DigestDeliveryFailedError(code);
  }
}

export async function processDigestRequest(
  deps: DigestDeliveryDeps,
  matchRunId: string,
): Promise<DigestOutcome> {
  const recorded = await recordDigest(deps.db, matchRunId, deps.now());
  if (!("kind" in recorded)) return recorded;

  const prepared = await prepareSend(deps, recorded.notificationId);
  if (prepared.kind === "done") return prepared.outcome;
  return sendPrepared(deps, prepared);
}
