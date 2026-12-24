import { and, eq, notExists } from "drizzle-orm";
import { z } from "zod";
import { notifications, savedSearches, searchRuns, users } from "@/db/schema";
import type { Database } from "@/db/types";
import { runDateSchema } from "./workflow-input";

export class NotificationPublishError extends Error {}

export type ReconcileNotificationsDeps = {
  db: Database;
  publishDigestRequest: (searchRunId: string) => Promise<void>;
};

const inputSchema = z.object({ runDate: runDateSchema });

async function listUnnotifiedEligibleRuns(
  db: Database,
  runDate: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: searchRuns.id })
    .from(searchRuns)
    .innerJoin(
      savedSearches,
      eq(savedSearches.latestSearchRunId, searchRuns.id),
    )
    .innerJoin(users, eq(users.id, savedSearches.userId))
    .where(
      and(
        eq(searchRuns.trigger, "scheduled"),
        eq(searchRuns.status, "complete"),
        eq(searchRuns.runDate, runDate),
        eq(savedSearches.status, "active"),
        eq(savedSearches.alertsEnabled, true),
        eq(users.emailDigestsEnabled, true),
        eq(users.emailVerified, true),
        notExists(
          db
            .select({ id: notifications.id })
            .from(notifications)
            .where(
              and(
                eq(notifications.savedSearchId, savedSearches.id),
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
  const searchRunIds = await listUnnotifiedEligibleRuns(deps.db, runDate);
  let republished = 0;
  let failed = 0;
  for (const searchRunId of searchRunIds) {
    try {
      await deps.publishDigestRequest(searchRunId);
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
