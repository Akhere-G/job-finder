"use client";

import Link from "next/link";
import { cn } from "cn";
import type { MenuNotification } from "./notification-requests";

const MENU_NOTIFICATION_LIMIT = 5;
const DIGEST_DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export type NotificationsState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; notifications: MenuNotification[] };

function jobsLabel(count: number): string {
  return `${count} new ${count === 1 ? "job" : "jobs"} for you`;
}

function digestDateLabel(digestDate: string): string {
  return DIGEST_DATE_FORMAT.format(new Date(`${digestDate}T00:00:00Z`));
}

function NotificationLink({
  notification,
  onOpen,
}: {
  notification: MenuNotification;
  onOpen: (notification: MenuNotification) => void;
}) {
  const isUnread = notification.readAt === null;
  return (
    <Link
      href="/jobs"
      onClick={() => onOpen(notification)}
      className="grid grid-cols-[0.625rem_minmax(0,1fr)] items-start gap-x-2 rounded-lg px-3 py-2 no-underline hover:bg-primary-wash"
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-1.5 size-2 rounded-full",
          isUnread ? "bg-error" : "bg-transparent",
        )}
      />
      <span className="grid min-w-0">
        <span className={isUnread ? "font-bold" : "font-medium"}>
          {jobsLabel(notification.jobCount)}
          {isUnread && <span className="sr-only">, Unread</span>}
        </span>
        <span className="text-muted text-[0.8125rem]">
          {digestDateLabel(notification.digestDate)}
        </span>
      </span>
    </Link>
  );
}

function SectionBody({
  state,
  onRetry,
  onOpen,
}: {
  state: NotificationsState;
  onRetry: () => void;
  onOpen: (notification: MenuNotification) => void;
}) {
  if (state.status === "loading") {
    return (
      <p role="status" className="text-muted px-3 py-2 text-sm">
        Loading notifications…
      </p>
    );
  }
  if (state.status === "failed") {
    return (
      <div className="grid justify-items-start gap-1 px-3 py-2 text-sm">
        <p>Couldn’t load your notifications.</p>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 cursor-pointer font-semibold underline"
        >
          Try again
        </button>
      </div>
    );
  }
  if (state.notifications.length === 0) {
    return (
      <p className="text-muted px-3 py-2 text-sm">No notifications yet.</p>
    );
  }
  return (
    <ul role="list" className="grid">
      {state.notifications.slice(0, MENU_NOTIFICATION_LIMIT).map((item) => (
        <li key={item.id}>
          <NotificationLink notification={item} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

export default function NotificationsMenuSection({
  headingId,
  state,
  onRetry,
  onOpen,
}: {
  headingId: string;
  state: NotificationsState;
  onRetry: () => void;
  onOpen: (notification: MenuNotification) => void;
}) {
  return (
    <section aria-labelledby={headingId} className="pb-1.5">
      <h2 id={headingId} className="mx-3 mt-1.5 mb-1 text-sm font-bold">
        Notifications
      </h2>
      <SectionBody state={state} onRetry={onRetry} onOpen={onOpen} />
    </section>
  );
}
