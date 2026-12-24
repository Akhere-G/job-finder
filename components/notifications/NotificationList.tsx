"use client";

import Link from "next/link";
import { useState } from "react";
import { JobTime } from "@/app/jobs/job-presentation";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requestJson } from "@/lib/api/request-json";

export type NotificationItem = {
  id: string;
  savedSearchId: string;
  searchName: string;
  digestDate: string;
  jobCount: number;
  deliveryStatus: string | null;
  readAt: string | null;
};

const DELIVERY_LABELS: Record<string, string> = {
  pending: "Sending",
  sent: "Emailed",
  failed: "Email failed",
  suppressed: "Not sent",
};
const MARK_FAILED = "That digest could not be marked as read. Try again.";

function rolesLabel(count: number): string {
  return `${count} new ${count === 1 ? "role" : "roles"}`;
}

async function markRead(id: string): Promise<boolean> {
  const response = await requestJson(`/api/notifications/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ read: true }),
  });
  return response?.ok ?? false;
}

export default function NotificationList({
  notifications: initial,
}: {
  notifications: NotificationItem[];
}) {
  const [items, setItems] = useState(initial);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  async function markItemRead(id: string) {
    setPendingId(id);
    setNotice(null);
    setFailure(null);
    const marked = await markRead(id);
    setPendingId(null);
    if (!marked) {
      setFailure(MARK_FAILED);
      return;
    }
    const readAt = new Date().toISOString();
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, readAt } : item)),
    );
    setNotice("Marked as read.");
  }

  if (items.length === 0) {
    return (
      <EmptyState title="No notifications yet.">
        <p className="max-w-[48ch] text-muted">
          Turn on email digests in{" "}
          <Link href="/settings" className="underline underline-offset-4">
            Settings
          </Link>{" "}
          and email alerts on a saved search to get one when there are new
          matches.
        </p>
      </EmptyState>
    );
  }

  return (
    <div className="mt-2 grid gap-2">
      <p role="status" className="text-sm">
        {notice}
      </p>
      {failure && (
        <p role="alert" className="text-sm text-error">
          {failure}
        </p>
      )}
      <ul role="list">
        {items.map((item) => {
          const isUnread = item.readAt === null;
          return (
            <li
              key={item.id}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 border-t border-divider px-1 py-3.5 last:border-b sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mt-2 size-2.5 rounded-full",
                  isUnread ? "bg-primary-border" : "bg-transparent",
                )}
              />
              <div className="min-w-0">
                <Link
                  href={`/searches/${item.savedSearchId}`}
                  className={cn(
                    "no-underline hover:underline [overflow-wrap:anywhere]",
                    isUnread ? "font-extrabold" : "font-semibold",
                  )}
                >
                  {item.searchName}
                </Link>
                <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-sm text-muted">
                  <span>{rolesLabel(item.jobCount)}</span>
                  {item.deliveryStatus && (
                    <span>
                      {DELIVERY_LABELS[item.deliveryStatus] ??
                        item.deliveryStatus}
                    </span>
                  )}
                  {isUnread && (
                    <span className="font-semibold text-foreground">
                      Unread
                    </span>
                  )}
                </p>
              </div>
              <div className="col-start-2 flex flex-wrap items-center gap-x-3 text-sm text-muted sm:col-start-3 sm:justify-end sm:text-right">
                <JobTime value={item.digestDate} dateOnly />
                {isUnread && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pendingId === item.id}
                    aria-label={`Mark ${item.searchName} digest as read`}
                    onClick={() => void markItemRead(item.id)}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
