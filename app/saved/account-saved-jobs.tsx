"use client";

import { useState } from "react";
import {
  loadSavedApplications,
  saveApplicationChange,
  type SavedApplication,
  type SavedApplicationsPage,
} from "@/components/applications/application-requests";
import { JobTime, salaryLabel } from "@/app/jobs/job-presentation";
import { ApplicationStatusSelect } from "@/components/applications/ApplicationStatusSelect";
import { ClosedRolesGroup } from "@/components/applications/ClosedRolesGroup";
import { Button } from "@/components/ui/button";
import {
  CLOSED_ROLES_NOTE,
  SavedJobRow,
  SavedJobsEmpty,
  SavedJobsHeading,
  savedJobsCount,
} from "./saved-job-row";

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

  const open = items.filter(({ jobClosed }) => !jobClosed);
  const closed = items.filter(({ jobClosed }) => jobClosed);

  function row(item: SavedApplication) {
    return (
      <SavedJobRow
        key={item.jobId}
        jobId={item.jobId}
        title={item.title}
        employerName={item.company.name}
        closed={item.jobClosed}
        facts={{
          location: item.location ?? "Location not stated",
          salary: salaryLabel(item.salary),
        }}
        applyUrl={item.applyUrl}
        provenance={
          <>
            Last checked <JobTime value={item.lastCheckedAt} />
          </>
        }
        statusControl={
          <ApplicationStatusSelect
            jobId={item.jobId}
            title={item.title}
            employerName={item.company.name}
            status={item.status}
          />
        }
        removeRef={item.jobId === restoredId ? focusButton : undefined}
        onRemove={() => remove(item)}
      />
    );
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

      <SavedJobsHeading
        heading={nextCursor ? "Saved jobs" : savedJobsCount(items.length)}
        description="Set a status once you’ve applied; it also shows on Applications."
      />
      {items.length === 0 ? (
        <SavedJobsEmpty />
      ) : (
        <>
          {open.length > 0 && (
            <ul
              className="[overflow-wrap:anywhere]"
              aria-label="Saved jobs"
              role="list"
            >
              {open.map(row)}
            </ul>
          )}
          <ClosedRolesGroup count={closed.length} note={CLOSED_ROLES_NOTE}>
            <ul aria-label="Closed saved jobs" role="list">
              {closed.map(row)}
            </ul>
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
