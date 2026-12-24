"use client";

import { ClipboardList } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "@/lib/domain/application-transitions";
import { trackerHref } from "@/lib/applications/tracker-filter";
import { ApplicationStatusSelect } from "./ApplicationStatusSelect";
import { APPLICATION_STATUS_LABELS } from "./application-labels";
import {
  loadTrackedApplications,
  type SavedApplication,
  type SavedApplicationsPage,
} from "./application-requests";

type ApplicationTrackerProps = {
  initial: SavedApplicationsPage;
  status?: ApplicationStatus;
};

function StatusFilter({ status }: { status?: ApplicationStatus }) {
  const options: { label: string; value?: ApplicationStatus }[] = [
    { label: "All" },
    ...APPLICATION_STATUSES.map((value) => ({
      label: APPLICATION_STATUS_LABELS[value],
      value,
    })),
  ];

  return (
    <nav aria-label="Filter by status" className="mt-5">
      <ul className="flex flex-wrap gap-2">
        {options.map(({ label, value }) => (
          <li key={label}>
            <Link
              href={trackerHref(value)}
              aria-current={value === status ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm font-semibold aria-[current=page]:border-(--primary-border) aria-[current=page]:bg-accent"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function EmptyTracker({ status }: { status?: ApplicationStatus }) {
  const heading = status
    ? `No jobs marked ${APPLICATION_STATUS_LABELS[status]}.`
    : "No tracked jobs yet.";

  return (
    <div className="mt-6 grid justify-items-center gap-2 rounded-xl border border-divider bg-surface px-4 py-8 text-center sm:py-12">
      <span className="mb-2 rounded-full bg-accent p-3" aria-hidden="true">
        <ClipboardList size={24} />
      </span>
      <h2 className="text-xl font-bold">{heading}</h2>
      {!status && (
        <p className="max-w-sm text-muted">
          Save a role or set its status to keep track of it here.
        </p>
      )}
      <Button asChild className="mt-3 border-(--primary-border) px-4">
        <Link href={status ? trackerHref() : "/search"}>
          {status ? "Show all tracked jobs" : "Search jobs"}
        </Link>
      </Button>
    </div>
  );
}

function TrackedRow({ item }: { item: SavedApplication }) {
  return (
    <tr role="row" className="block py-4 sm:table-row sm:py-0">
      <td
        role="cell"
        className="block sm:table-cell sm:py-4 sm:pr-4 sm:align-top [overflow-wrap:anywhere]"
      >
        <Link
          className="inline-flex min-h-11 items-center font-bold underline decoration-(--primary-border) underline-offset-4"
          href={`/jobs/${item.jobId}`}
          prefetch={false}
        >
          {item.title}
        </Link>
        <p>{item.company.name}</p>
        {item.reviewState === "saved" && <p className="text-muted">Saved</p>}
        {item.jobClosed && <p className="font-semibold">Role closed</p>}
      </td>
      <td role="cell" className="block pt-2 sm:table-cell sm:py-4 sm:align-top">
        <ApplicationStatusSelect
          jobId={item.jobId}
          title={item.title}
          employerName={item.company.name}
          status={item.status}
        />
      </td>
    </tr>
  );
}

export function ApplicationTracker({
  initial,
  status,
}: ApplicationTrackerProps) {
  const [items, setItems] = useState(initial.applications);
  const [nextCursor, setNextCursor] = useState(initial.nextCursor);
  const [message, setMessage] = useState("");
  const [isLoadingMore, setIsLoadingMore] = useState(false);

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
      <StatusFilter status={status} />
      <p role="status" className="text-sm text-muted not-empty:py-2">
        {message}
      </p>

      {items.length === 0 ? (
        <EmptyTracker status={status} />
      ) : (
        <table
          role="table"
          aria-label="Tracked jobs"
          className="mt-4 block w-full divide-y divide-divider sm:table"
        >
          <thead
            role="rowgroup"
            className="sr-only sm:not-sr-only sm:table-header-group"
          >
            <tr role="row" className="text-left text-sm text-muted">
              <th
                role="columnheader"
                scope="col"
                className="py-2 pr-4 font-semibold"
              >
                Job
              </th>
              <th
                role="columnheader"
                scope="col"
                className="py-2 font-semibold"
              >
                Status
              </th>
            </tr>
          </thead>
          <tbody
            role="rowgroup"
            className="block divide-y divide-divider sm:table-row-group"
          >
            {items.map((item) => (
              <TrackedRow key={item.jobId} item={item} />
            ))}
          </tbody>
        </table>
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
