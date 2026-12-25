import { and, eq, notExists } from "drizzle-orm";
import { z } from "zod";
import { matchRuns, notifications, users } from "@/db/schema";
import type { Database } from "@/db/types";
import { runDateSchema } from "./workflow-input";

export class NotificationPublishError extends Error {}

export type ReconcileNotificationsDeps = {
  db: Database;
  publishDigestRequest: (matchRunId: string) => Promise<void>;
};

const inputSchema = z.object({ runDate: runDateSchema });

async function listUnnotifiedEligibleRuns(
  db: Database,
  runDate: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: matchRuns.id })
    .from(matchRuns)
    .innerJoin(users, eq(users.id, matchRuns.userId))
    .where(
      and(
        eq(matchRuns.status, "complete"),
        eq(matchRuns.runDate, runDate),
        eq(users.emailDigestsEnabled, true),
        eq(users.emailVerified, true),
        notExists(
          db
            .select({ id: notifications.id })
            .from(notifications)
            .where(
              and(
                eq(notifications.userId, matchRuns.userId),
                eq(notifications.digestDate, runDate),
              ),
            ),
        ),
      ),
    );
  const ids: string[] = [];
  for (const { id } of rows) ids.push(id);
  return ids;
}

export async function reconcileNotifications(
  deps: ReconcileNotificationsDeps,
  input: unknown,
): Promise<{ republished: number }> {
  const { runDate } = inputSchema.parse(input);
  const matchRunIds = await listUnnotifiedEligibleRuns(deps.db, runDate);
  let republished = 0;
  let failed = 0;
  for (const matchRunId of matchRunIds) {
    try {
      await deps.publishDigestRequest(matchRunId);
      republished += 1;
    } catch {
      failed += 1;
    }
  }
  if (failed > 0) {
    throw new NotificationPublishError(
      `${failed} digest requests could not be published`,
    );
  }
  return { republished };
}
