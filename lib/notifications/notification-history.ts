import { and, count, desc, eq, isNull } from "drizzle-orm";
import {
  notificationDeliveries,
  notificationJobs,
  notifications,
  savedSearches,
} from "@/db/schema";
import type { Database } from "@/db/types";
import { isUuid } from "@/lib/searches/saved-search-queries";

export const NOTIFICATION_HISTORY_LIMIT = 100;

export type NotificationEntry = {
  id: string;
  savedSearchId: string;
  searchName: string;
  digestDate: string;
  jobCount: number;
  deliveryStatus: string | null;
  readAt: Date | null;
  createdAt: Date;
};

export async function listNotifications(
  db: Database,
  userId: string,
  { unreadOnly }: { unreadOnly: boolean },
): Promise<NotificationEntry[]> {
  const ownedBy = eq(notifications.userId, userId);
  return db
    .select({
      id: notifications.id,
      savedSearchId: notifications.savedSearchId,
      searchName: savedSearches.name,
      digestDate: notifications.digestDate,
      jobCount: count(notificationJobs.jobId),
      deliveryStatus: notificationDeliveries.status,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .innerJoin(savedSearches, eq(savedSearches.id, notifications.savedSearchId))
    .leftJoin(
      notificationJobs,
      eq(notificationJobs.notificationId, notifications.id),
    )
    .leftJoin(
      notificationDeliveries,
      and(
        eq(notificationDeliveries.notificationId, notifications.id),
        eq(notificationDeliveries.channel, "email"),
      ),
    )
    .where(unreadOnly ? and(ownedBy, isNull(notifications.readAt)) : ownedBy)
    .groupBy(
      notifications.id,
      savedSearches.name,
      notificationDeliveries.status,
    )
    .orderBy(desc(notifications.digestDate), desc(notifications.id))
    .limit(NOTIFICATION_HISTORY_LIMIT);
}

export async function markNotificationRead(
  db: Database,
  userId: string,
  notificationId: string,
  now: Date,
): Promise<boolean> {
  if (!isUuid(notificationId)) return false;
  const owned = and(
    eq(notifications.id, notificationId),
    eq(notifications.userId, userId),
  );
  const [found] = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(owned);
  if (!found) return false;
  await db
    .update(notifications)
    .set({ readAt: now })
    .where(and(owned, isNull(notifications.readAt)));
  return true;
}
