"use client";

import Link from "next/link";
import { useState } from "react";
import { salaryLabel } from "@/app/jobs/job-presentation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { trackerHref } from "@/lib/applications/tracker-filter";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "@/lib/domain/application-transitions";
import {
  type TrackedApplicationCounts,
  updateTrackedCounts,
} from "@/lib/domain/tracked-application-counts";
import { ApplicationStatusSelect } from "./ApplicationStatusSelect";
import { ClosedRolesGroup } from "./ClosedRolesGroup";
import { APPLICATION_STATUS_LABELS } from "./application-labels";
import {
  loadTrackedApplications,
  type SavedApplication,
  type SavedApplicationsPage,
} from "./application-requests";

type ApplicationTrackerProps = {
  initial: SavedApplicationsPage & { counts: TrackedApplicationCounts };
  status?: ApplicationStatus;
};

type StatusChange = (item: SavedApplication, next: ApplicationStatus) => void;

const CELL = "block sm:table-cell sm:border-b sm:border-divider sm:px-2";

function StatusFilter({
  status,
  counts,
}: {
  status?: ApplicationStatus;
  counts: TrackedApplicationCounts;
}) {
  const options: { label: string; value?: ApplicationStatus; count: number }[] =
    [
      { label: "All", count: counts.all },
      ...APPLICATION_STATUSES.map((value) => ({
        label: APPLICATION_STATUS_LABELS[value],
        value,
        count: counts[value],
      })),
    ];

  return (
    <nav aria-label="Filter by status" className="mb-4.5">
      <ul className="flex flex-wrap gap-2">
        {options.map(({ label, value, count }) => (
          <li key={label}>
            <Link
              href={trackerHref(value)}
              aria-current={value === status ? "page" : undefined}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-sm font-semibold aria-[current=page]:border-primary-border aria-[current=page]:bg-primary-soft aria-[current=page]:font-extrabold"
            >
              {label} <span className="text-muted">{count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function EmptyTracker({ status }: { status?: ApplicationStatus }) {
  return (
    <EmptyState
      title={
        status
          ? `No jobs marked ${APPLICATION_STATUS_LABELS[status]}.`
          : "No tracked jobs yet."
      }
      actions={
        status ? (
          <Button asChild variant="secondary">
            <Link href={trackerHref()}>Show all tracked jobs</Link>
          </Button>
        ) : (
          <Button asChild>
            <Link href="/search">Search jobs</Link>
          </Button>
        )
      }
    >
      {!status && (
        <p className="text-muted">
          Save a role or set its status to keep track of it here.
        </p>
      )}
    </EmptyState>
  );
}

function TrackedRow({
  item,
  onStatusChange,
}: {
  item: SavedApplication;
  onStatusChange: StatusChange;
}) {
  return (
    <tr
      role="row"
      className="block border-b border-divider py-3.5 sm:table-row sm:border-0 sm:py-0"
    >
      <td role="cell" className={`${CELL} sm:py-3.5 [overflow-wrap:anywhere]`}>
        <span className="flex flex-wrap items-center gap-2">
          <Link
            className="inline-flex min-h-11 items-center font-extrabold no-underline hover:underline"
            href={`/jobs/${item.jobId}`}
            prefetch={false}
          >
            {item.title}
          </Link>
          {item.reviewState === "saved" && <Badge>Saved</Badge>}
          {item.jobClosed && <Badge tone="red">Role closed</Badge>}
        </span>
      </td>
      <td role="cell" className={`${CELL} sm:py-3.5`}>
        {item.company.name}
      </td>
      <td
        role="cell"
        className={`${CELL} text-muted sm:py-3.5 sm:text-foreground`}
      >
        {item.location ?? "Location not stated"}
      </td>
      <td
        role="cell"
        className={`${CELL} text-sm text-muted sm:py-3.5 sm:text-foreground`}
      >
        {salaryLabel(item.salary)}
      </td>
      <td role="cell" className={`${CELL} pt-2 sm:py-3.5`}>
        <ApplicationStatusSelect
          jobId={item.jobId}
          title={item.title}
          employerName={item.company.name}
          status={item.status}
          onStatusChange={(next) => onStatusChange(item, next)}
        />
      </td>
    </tr>
  );
}

function TrackedTable({
  items,
  label,
  onStatusChange,
}: {
  items: SavedApplication[];
  label: string;
  onStatusChange: StatusChange;
}) {
  return (
    <table
      role="table"
      aria-label={label}
      className="block w-full border-collapse sm:table"
    >
      <thead
        role="rowgroup"
        className="sr-only sm:not-sr-only sm:table-header-group"
      >
        <tr role="row" className="text-left text-sm text-muted">
          {["Job", "Employer", "Location", "Salary", "Status"].map(
            (heading) => (
              <th
                key={heading}
                role="columnheader"
                scope="col"
                className="border-b border-divider px-2 py-2.5 font-semibold"
              >
                {heading}
              </th>
            ),
          )}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block sm:table-row-group">
        {items.map((item) => (
          <TrackedRow
            key={item.jobId}
            item={item}
            onStatusChange={onStatusChange}
          />
        ))}
      </tbody>
    </table>
  );
}

export function ApplicationTracker({
  initial,
  status,
}: ApplicationTrackerProps) {
  const [items, setItems] = useState(initial.applications);
  const [counts, setCounts] = useState(initial.counts);
  const [nextCursor, setNextCursor] = useState(initial.nextCursor);
  const [message, setMessage] = useState("");
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const open = items.filter(({ jobClosed }) => !jobClosed);
  const closed = items.filter(({ jobClosed }) => jobClosed);

  const changeStatus: StatusChange = (item, next) => {
    const current = items.find(({ jobId }) => jobId === item.jobId) ?? item;
    setCounts((previous) =>
      updateTrackedCounts(previous, current, { ...current, status: next }),
    );
    setItems((previous) =>
      previous.map((entry) =>
        entry.jobId === item.jobId ? { ...entry, status: next } : entry,
      ),
    );
  };

  async function showMore() {
    if (!nextCursor) return;
    setIsLoadingMore(true);
    const page = await loadTrackedApplications(status, nextCursor);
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
      <StatusFilter status={status} counts={counts} />
      <p role="status" className="text-sm text-muted not-empty:py-2">
        {message}
      </p>

      {items.length === 0 ? (
        <EmptyTracker status={status} />
      ) : (
        <>
          {open.length > 0 && (
            <TrackedTable
              items={open}
              label="Tracked jobs"
              onStatusChange={changeStatus}
            />
          )}
          <ClosedRolesGroup count={closed.length}>
            <TrackedTable
              items={closed}
              label="Closed tracked jobs"
              onStatusChange={changeStatus}
            />
          </ClosedRolesGroup>
        </>
      )}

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
    </>
  );
}
