import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";
import NotificationList from "@/components/notifications/NotificationList";
import { db } from "@/db/client";
import { listNotifications } from "@/lib/notifications/notification-history";

export const metadata: Metadata = {
  title: "Notifications",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function NotificationsPage() {
  return (
    <SignedInPage path="/notifications" title="Notifications">
      {async (user) => {
        const entries = await listNotifications(db, user.id, {
          unreadOnly: false,
        });
        return (
          <NotificationList
            notifications={entries.map((entry) => ({
              id: entry.id,
              savedSearchId: entry.savedSearchId,
              searchName: entry.searchName,
              digestDate: entry.digestDate,
              jobCount: entry.jobCount,
              deliveryStatus: entry.deliveryStatus,
              readAt: entry.readAt?.toISOString() ?? null,
            }))}
          />
        );
      }}
    </SignedInPage>
  );
}
