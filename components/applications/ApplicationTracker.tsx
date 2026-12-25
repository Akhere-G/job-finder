"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { JobTime, salaryLabel } from "@/app/jobs/job-presentation";
import { JobRow } from "@/components/jobs/JobRow";
import type { ActionsMenuItem } from "@/components/ui/actions-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { RowList } from "@/components/ui/row-list";
import { StateBlock } from "@/components/ui/state-block";
import { UndoToast } from "@/components/ui/toast";
import {
  NOT_FOR_ME_FILTER,
  trackerHref,
  type TrackerFilter,
} from "@/lib/applications/tracker-filter";
import {
  APPLICATION_STATUSES,
  type ApplicationChange,
  type ApplicationStatus,
} from "@/lib/domain/application-transitions";
import {
  type TrackedApplicationCounts,
  updateTrackedCounts,
} from "@/lib/domain/tracked-application-counts";
import { ApplicationStatusSelect } from "./ApplicationStatusSelect";
import {
  APPLICATION_STATUS_LABELS,
  NOT_FOR_ME_LABEL,
} from "./application-labels";
import {
  loadTrackedApplications,
  saveApplicationChange,
  type SavedApplication,
  type SavedApplicationsPage,
} from "./application-requests";

const TOAST_MS = 6000;

type ApplicationTrackerProps = {
  initial: SavedApplicationsPage & { counts: TrackedApplicationCounts };
  filter?: TrackerFilter;
};

type Removal = {
  item: SavedApplication;
  after: SavedApplication;
  index: number;
  restore: ApplicationChange;
  message: string;
};

type RemoveAction = {
  label: string;
  change: ApplicationChange;
  restore: ApplicationChange;
  done: string;
};

function filterLabel(filter: TrackerFilter): string {
  return filter === NOT_FOR_ME_FILTER
    ? NOT_FOR_ME_LABEL
    : APPLICATION_STATUS_LABELS[filter];
}

function removeAction(
  item: SavedApplication,
  filter: TrackerFilter | undefined,
): RemoveAction {
  if (filter === NOT_FOR_ME_FILTER) {
    return {
      label: "Show in my jobs again",
      change: { reviewState: "opened" },
      restore: { reviewState: "dismissed" },
      done: `${item.title} moved out of Not for me.`,
    };
  }
  const saved = item.status === "saved";
  return {
    label: saved ? "Unsave" : "Remove from Applications",
    change: { status: null },
    restore: { status: item.status },
    done: saved
      ? `${item.title} unsaved.`
      : `${item.title} removed from Applications.`,
  };
}

function applyChange(
  item: SavedApplication,
  change: ApplicationChange,
): SavedApplication {
  return {
    ...item,
    status: change.status === undefined ? item.status : change.status,
    reviewState: change.reviewState ?? item.reviewState,
  };
}

function insertAt(
  items: SavedApplication[],
  item: SavedApplication,
  index: number,
): SavedApplication[] {
  const restored = [...items];
  restored.splice(Math.min(index, restored.length), 0, item);
  return restored;
}

function StatusChips({
  filter,
  counts,
}: {
  filter?: TrackerFilter;
  counts: TrackedApplicationCounts;
}) {
  const options: { label: string; value?: TrackerFilter; count: number }[] = [
    { label: "All", count: counts.all },
  ];
  for (const value of APPLICATION_STATUSES) {
    options.push({
      label: APPLICATION_STATUS_LABELS[value],
      value,
      count: counts[value],
    });
  }
  if (counts.dismissed > 0 || filter === NOT_FOR_ME_FILTER) {
    options.push({
      label: NOT_FOR_ME_LABEL,
      value: NOT_FOR_ME_FILTER,
      count: counts.dismissed,
    });
  }

  return (
    <nav aria-label="Filter by status" className="-mx-1 mb-4 overflow-x-auto">
      <ul className="flex w-max gap-2 px-1 pb-1">
        {options.map(({ label, value, count }) => (
          <li key={label}>
            <Link
              href={trackerHref(value)}
              aria-current={value === filter ? "page" : undefined}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-divider bg-surface px-3.5 text-sm font-semibold whitespace-nowrap no-underline hover:border-primary-border aria-[current=page]:border-primary-border aria-[current=page]:bg-primary-soft aria-[current=page]:font-extrabold"
            >
              {label} <span className="text-muted">{count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function EmptyTracker({ filter }: { filter?: TrackerFilter }) {
  if (filter) {
    return (
      <StateBlock
        title={`No jobs marked ${filterLabel(filter)}.`}
        actions={
          <Button asChild variant="secondary">
            <Link href={trackerHref()}>Show all tracked jobs</Link>
          </Button>
        }
      />
    );
  }
  return (
    <StateBlock
      title="Nothing tracked yet"
      actions={
        <Button asChild>
          <Link href="/search">Search jobs</Link>
        </Button>
      }
    >
      Save a job or mark it as applied and it lands here, so you can keep track
      of where each one is.
    </StateBlock>
  );
}

function TrackedRow({
  item,
  filter,
  onStatusChange,
  onRemove,
}: {
  item: SavedApplication;
  filter?: TrackerFilter;
  onStatusChange: (next: ApplicationStatus | null) => void;
  onRemove: (action: RemoveAction) => void;
}) {
  const action = removeAction(item, filter);
  const menuItems: ActionsMenuItem[] = [
    {
      kind: "button",
      label: action.label,
      tone: "danger",
      onSelect: () => onRemove(action),
    },
  ];

  return (
    <JobRow
      title={item.title}
      href={`/jobs/${item.jobId}`}
      employerName={item.company.name}
      facts={[item.location ?? "Location not stated", salaryLabel(item.salary)]}
      applyUrl={item.jobClosed ? null : item.applyUrl}
      applyLabel={`Open on ${item.company.name}`}
      badges={
        item.jobClosed || item.reviewState === NOT_FOR_ME_FILTER ? (
          <>
            {item.jobClosed && <Badge tone="red">Role closed</Badge>}
            {item.reviewState === NOT_FOR_ME_FILTER && (
              <Badge tone="grey">{NOT_FOR_ME_LABEL}</Badge>
            )}
          </>
        ) : null
      }
      menuItems={menuItems}
      trailing={
        <>
          <span className="text-sm text-muted">
            Updated <JobTime value={item.updatedAt} dateOnly />
          </span>
          <ApplicationStatusSelect
            jobId={item.jobId}
            title={item.title}
            employerName={item.company.name}
            status={item.status}
            onStatusChange={onStatusChange}
          />
        </>
      }
    />
  );
}

export function ApplicationTracker({
  initial,
  filter,
}: ApplicationTrackerProps) {
  const [items, setItems] = useState(initial.applications);
  const [counts, setCounts] = useState(initial.counts);
  const [nextCursor, setNextCursor] = useState(initial.nextCursor);
  const [message, setMessage] = useState("");
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [removal, setRemoval] = useState<Removal | null>(null);

  useEffect(() => {
    if (!removal) return;
    const timer = window.setTimeout(() => setRemoval(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [removal]);

  function changeStatus(
    item: SavedApplication,
    next: ApplicationStatus | null,
  ) {
    const current = items.find(({ jobId }) => jobId === item.jobId) ?? item;
    const updated = { ...current, status: next };
    setCounts((previous) => updateTrackedCounts(previous, current, updated));
    setItems((previous) =>
      previous.map((entry) => (entry.jobId === item.jobId ? updated : entry)),
    );
  }

  async function remove(item: SavedApplication, action: RemoveAction) {
    const index = items.findIndex(({ jobId }) => jobId === item.jobId);
    const after = applyChange(item, action.change);
    setRemoval(null);
    setItems((current) => current.filter(({ jobId }) => jobId !== item.jobId));
    setCounts((previous) => updateTrackedCounts(previous, item, after));
    const saved = await saveApplicationChange(item.jobId, action.change);
    if (!saved) {
      setItems((current) => insertAt(current, item, index));
      setCounts((previous) => updateTrackedCounts(previous, after, item));
      setMessage(`Couldn’t update ${item.title}. Try again.`);
      return;
    }
    setMessage("");
    setRemoval({
      item,
      after,
      index,
      restore: action.restore,
      message: action.done,
    });
  }

  async function undoRemoval() {
    if (!removal) return;
    const { item, after, index, restore } = removal;
    setRemoval(null);
    const saved = await saveApplicationChange(item.jobId, restore);
    if (!saved) {
      setMessage(`Couldn’t restore ${item.title}. Try again.`);
      return;
    }
    setItems((current) => insertAt(current, item, index));
    setCounts((previous) => updateTrackedCounts(previous, after, item));
    setMessage(`${item.title} restored.`);
  }

  async function showMore() {
    if (!nextCursor) return;
    setIsLoadingMore(true);
    const page = await loadTrackedApplications(filter, nextCursor);
    setIsLoadingMore(false);
    if (!page) {
      setMessage("Couldn’t load more tracked jobs. Try again.");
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
      <StatusChips filter={filter} counts={counts} />
      <p role="status" className="text-sm text-muted not-empty:pb-2">
        {message}
      </p>

      <PageCard padded={false}>
        {items.length === 0 ? (
          <EmptyTracker filter={filter} />
        ) : (
          <RowList label="Tracked jobs">
            {items.map((item) => (
              <TrackedRow
                key={item.jobId}
                item={item}
                filter={filter}
                onStatusChange={(next) => changeStatus(item, next)}
                onRemove={(action) => remove(item, action)}
              />
            ))}
          </RowList>
        )}
      </PageCard>

      {nextCursor && (
        <div className="grid justify-items-center py-5">
          <Button
            type="button"
            variant="secondary"
            disabled={isLoadingMore}
            onClick={showMore}
          >
            Show more
          </Button>
        </div>
      )}

      {removal && <UndoToast message={removal.message} onUndo={undoRemoval} />}
    </>
  );
}
