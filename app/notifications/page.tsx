import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";
import NotificationList from "@/components/notifications/NotificationList";
import EmailDigestsSetting from "@/components/settings/EmailDigestsSetting";
import { db } from "@/db/client";
import { readDigestSettings } from "@/lib/accounts/digest-settings";
import { listNotifications } from "@/lib/notifications/notification-history";

export const metadata: Metadata = {
  title: "Notifications",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

const sectionHeading =
  "text-section leading-tight font-extrabold tracking-[-0.02em]";

export default function NotificationsPage() {
  return (
    <SignedInPage
      path="/notifications"
      title="Notifications"
      lede="Email digests we’ve sent you, newest first."
    >
      {async (user) => {
        const [entries, digests] = await Promise.all([
          listNotifications(db, user.id, { unreadOnly: false }),
          readDigestSettings(db, user.id),
        ]);
        return (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
            <section
              aria-labelledby="digests-heading"
              className="grid min-w-0 content-start gap-1"
            >
              <h2 id="digests-heading" className={sectionHeading}>
                Recent digests
              </h2>
              <p className="text-muted">At most one per search each day.</p>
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
            </section>
            <aside
              aria-labelledby="delivery-heading"
              className="grid content-start gap-2 lg:border-l lg:border-divider lg:pl-8"
            >
              <h2 id="delivery-heading" className={sectionHeading}>
                Delivery
              </h2>
              <p className="text-muted [overflow-wrap:anywhere]">
                Sent to {user.email}.
              </p>
              <EmailDigestsSetting
                initialEnabled={digests.emailDigestsEnabled}
                emailVerified={digests.emailVerified}
              />
            </aside>
          </div>
        );
      }}
    </SignedInPage>
  );
}
