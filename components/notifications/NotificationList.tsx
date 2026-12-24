"use client";

import Link from "next/link";
import { useState } from "react";
import { JobTime } from "@/app/jobs/job-presentation";
import { Button } from "@/components/ui/button";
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
      <div className="mt-6 grid gap-2">
        <p>No digests yet.</p>
        <p className="text-muted">
          Turn on email digests in{" "}
          <Link href="/settings" className="underline underline-offset-4">
            Settings
          </Link>{" "}
          and email alerts on a search to get one email a day with its new jobs.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6 grid gap-3">
      <p role="status" className="text-sm">
        {notice}
      </p>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      <ul className="divide-y divide-divider" role="list">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3"
          >
            <JobTime value={item.digestDate} dateOnly />
            <Link
              href={`/searches/${item.savedSearchId}`}
              className="font-semibold underline underline-offset-4 [overflow-wrap:anywhere]"
            >
              {item.searchName}
            </Link>
            <span>{rolesLabel(item.jobCount)}</span>
            {item.deliveryStatus && (
              <span className="text-muted">
                {DELIVERY_LABELS[item.deliveryStatus] ?? item.deliveryStatus}
              </span>
            )}
            {item.readAt === null && (
              <>
                <strong>Unread</strong>
                <Button
                  variant="secondary"
                  className="px-3 sm:ms-auto"
                  disabled={pendingId === item.id}
                  aria-label={`Mark ${item.searchName} digest as read`}
                  onClick={() => void markItemRead(item.id)}
                >
                  Mark as read
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
