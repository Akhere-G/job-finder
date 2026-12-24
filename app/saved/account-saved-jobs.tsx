"use client";

import { Bookmark } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  loadSavedApplications,
  saveApplicationChange,
  type SavedApplication,
  type SavedApplicationsPage,
} from "@/components/applications/application-requests";
import { Button } from "@/components/ui/button";

function focusButton(button: HTMLButtonElement | null) {
  button?.focus();
}

function insertAt(
  items: SavedApplication[],
  item: SavedApplication,
  index: number,
) {
  const restored = [...items];
  restored.splice(Math.min(index, restored.length), 0, item);
  return restored;
}

export function AccountSavedJobs({
  initial,
}: {
  initial: SavedApplicationsPage;
}) {
  const [items, setItems] = useState(initial.applications);
  const [nextCursor, setNextCursor] = useState(initial.nextCursor);
  const [message, setMessage] = useState("");
  const [removed, setRemoved] = useState<{
    item: SavedApplication;
    index: number;
  } | null>(null);
  const [restoredId, setRestoredId] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  async function remove(item: SavedApplication) {
    const index = items.findIndex(({ jobId }) => jobId === item.jobId);
    setRestoredId(null);
    setRemoved(null);
    setItems((current) => current.filter(({ jobId }) => jobId !== item.jobId));
    const saved = await saveApplicationChange(item.jobId, {
      reviewState: "opened",
    });
    if (!saved) {
      setItems((current) => insertAt(current, item, index));
      setMessage(`Couldn’t remove ${item.title}. Try again.`);
      return;
    }
    setRemoved({ item, index });
    setMessage(`${item.title} removed.`);
  }

  async function undoRemove() {
    if (!removed) return;
    const { item, index } = removed;
    setItems((current) => insertAt(current, item, index));
    setRemoved(null);
    const saved = await saveApplicationChange(item.jobId, {
      reviewState: "saved",
    });
    if (!saved) {
      setItems((current) =>
        current.filter(({ jobId }) => jobId !== item.jobId),
      );
      setRemoved(removed);
      setMessage(`Couldn’t restore ${item.title}. Try again.`);
      return;
    }
    setRestoredId(item.jobId);
    setMessage(`${item.title} restored.`);
  }

  async function showMore() {
    if (!nextCursor) return;
    setIsLoadingMore(true);
    const page = await loadSavedApplications(nextCursor);
    setIsLoadingMore(false);
    if (!page) {
      setMessage("Couldn’t load more saved jobs. Try again.");
      return;
    }
    setMessage("");
    setItems((current) => {
      const known = new Set(current.map(({ jobId }) => jobId));
      return [
        ...current,
        ...page.applications.filter(({ jobId }) => !known.has(jobId)),
      ];
    });
    setNextCursor(page.nextCursor);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 has-[button]:py-2">
        <p role="status" className="text-sm text-muted not-empty:py-2">
          {message}
        </p>
        {removed && (
          <Button
            key={removed.item.jobId}
            ref={focusButton}
            type="button"
            variant="ghost"
            className="underline underline-offset-4"
            aria-label={`Undo removing ${removed.item.title} at ${removed.item.company.name}`}
            onClick={undoRemove}
          >
            Undo
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="mt-6 grid justify-items-center gap-2 rounded-xl border border-divider bg-surface px-4 py-8 text-center sm:py-12">
          <span className="mb-2 rounded-full bg-accent p-3" aria-hidden="true">
            <Bookmark size={24} />
          </span>
          <h2 className="text-xl font-bold">No saved jobs yet.</h2>
          <p className="max-w-sm text-muted">
            Save a role to come back to it later.
          </p>
          <Button asChild className="mt-3 border-(--primary-border) px-4">
            <Link href="/search">Search jobs</Link>
          </Button>
        </div>
      ) : (
        <ul
          className="divide-y divide-divider [overflow-wrap:anywhere]"
          aria-label="Saved jobs"
          role="list"
        >
          {items.map((item) => (
            <li
              key={item.jobId}
              className="py-4 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4"
            >
              <div>
                <h2 className="text-lg leading-tight font-bold">
                  <Link
                    className="inline-flex min-h-11 items-center underline decoration-(--primary-border) underline-offset-4"
                    href={`/jobs/${item.jobId}`}
                    prefetch={false}
                  >
                    {item.title}
                  </Link>
                </h2>
                <p>{item.company.name}</p>
                {item.jobClosed && <p className="font-semibold">Role closed</p>}
              </div>
              <Button
                ref={item.jobId === restoredId ? focusButton : undefined}
                type="button"
                variant="secondary"
                className="mt-3 sm:mt-0"
                aria-label={`Remove ${item.title} at ${item.company.name}`}
                onClick={() => remove(item)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      {nextCursor && (
        <Button
          type="button"
          variant="secondary"
          className="mt-4"
          disabled={isLoadingMore}
          onClick={showMore}
        >
          Show more
        </Button>
      )}
    </>
  );
}
