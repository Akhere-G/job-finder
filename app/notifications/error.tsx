"use client";

import PageLoadError from "@/components/PageLoadError";

export default function NotificationsError({ retry }: { retry: () => void }) {
  return (
    <PageLoadError
      pageTitle="Notifications"
      title="We couldn’t load your notifications"
      retry={retry}
    />
  );
}
