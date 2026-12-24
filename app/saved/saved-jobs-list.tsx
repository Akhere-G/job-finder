"use client";

import { useState, useSyncExternalStore } from "react";
import { JobTime } from "@/app/jobs/job-presentation";
import { Button } from "@/components/ui/button";
import {
  SavedJobRow,
  SavedJobsEmpty,
  SavedJobsHeading,
  savedJobsCount,
} from "./saved-job-row";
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

      <SavedJobsHeading
        heading={savedJobsCount(jobs.length)}
        description="Only you can see these. Clearing your browser data removes them."
      />
      {jobs.length === 0 ? (
        <SavedJobsEmpty />
      ) : (
        <ul
          className="[overflow-wrap:anywhere]"
          aria-label="Saved jobs"
          role="list"
        >
          {jobs.map((job) => (
            <SavedJobRow
              key={job.jobId}
              jobId={job.jobId}
              title={job.title}
              employerName={job.employerName}
              provenance={
                <>
                  Saved <JobTime value={job.savedAt} dateOnly />
                </>
              }
              removeRef={job.jobId === restoredId ? focusButton : undefined}
              onRemove={() => remove(job)}
            />
          ))}
        </ul>
      )}
    </>
  );
}
