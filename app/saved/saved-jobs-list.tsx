"use client";

import { Bookmark } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { JobTime } from "@/app/jobs/job-presentation";
import { Button } from "@/components/ui/button";
import {
  getServerSavedJobs,
  readSavedJobs,
  removeSavedJob,
  saveJob,
  subscribeToSavedJobs,
  type SavedJob,
} from "@/lib/jobs/saved-jobs";

function focusButton(button: HTMLButtonElement | null) {
  button?.focus();
}

export function SavedJobsList() {
  const { status, jobs } = useSyncExternalStore(
    subscribeToSavedJobs,
    readSavedJobs,
    getServerSavedJobs,
  );
  const [message, setMessage] = useState("");
  const [removed, setRemoved] = useState<SavedJob | null>(null);
  const [restoredId, setRestoredId] = useState<string | null>(null);

  function remove(job: SavedJob) {
    if (!removeSavedJob(job.jobId)) {
      setMessage("Couldn’t remove the job from this browser. Try again.");
      return;
    }

    setRestoredId(null);
    setRemoved(job);
    setMessage(`${job.title} removed.`);
  }

  function undoRemove() {
    if (!removed) return;
    if (!saveJob(removed)) {
      setMessage("Couldn’t restore the job in this browser. Try again.");
      return;
    }

    setRestoredId(removed.jobId);
    setRemoved(null);
    setMessage(`${removed.title} restored.`);
  }

  if (status !== "ready") {
    return (
      <p role="status" className="mt-6 text-muted">
        {status === "loading"
          ? "Loading saved jobs…"
          : "Saved jobs are unavailable because browser storage is blocked."}
      </p>
    );
  }

  const canUndo = removed && !jobs.some(({ jobId }) => jobId === removed.jobId);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 has-[button]:py-2">
        <p role="status" className="text-sm text-muted not-empty:py-2">
          {message}
        </p>
        {canUndo && (
          <Button
            key={removed.jobId}
            ref={focusButton}
            type="button"
            variant="ghost"
            className="underline underline-offset-4"
            aria-label={`Undo removing ${removed.title} at ${removed.employerName}`}
            onClick={undoRemove}
          >
            Undo
          </Button>
        )}
      </div>

      {jobs.length === 0 ? (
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
          {jobs.map((job) => (
            <li
              key={job.jobId}
              className="py-4 sm:grid sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-center sm:gap-4"
            >
              <div>
                <h2 className="text-lg leading-tight font-bold">
                  <Link
                    className="inline-flex min-h-11 items-center underline decoration-(--primary-border) underline-offset-4"
                    href={`/jobs/${job.jobId}`}
                    prefetch={false}
                  >
                    {job.title}
                  </Link>
                </h2>
                <p>{job.employerName}</p>
              </div>
              <p className="mt-2 text-sm text-muted sm:mt-0">
                Saved <JobTime value={job.savedAt} dateOnly />
              </p>
              <Button
                ref={job.jobId === restoredId ? focusButton : undefined}
                type="button"
                variant="secondary"
                className="mt-3 sm:mt-0"
                aria-label={`Remove ${job.title} at ${job.employerName}`}
                onClick={() => remove(job)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
