"use client";

import { Bookmark } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  getServerSavedJobs,
  readSavedJobs,
  removeSavedJob,
  saveJob,
  subscribeToSavedJobs,
  type SavedJob,
} from "@/lib/jobs/saved-jobs";

export function SaveToggle(job: Omit<SavedJob, "savedAt">) {
  const { status, jobs } = useSyncExternalStore(
    subscribeToSavedJobs,
    readSavedJobs,
    getServerSavedJobs,
  );
  const savedJob = jobs.find(({ jobId }) => jobId === job.jobId);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState("");
  const [undo, setUndo] = useState<{
    action: "save" | "remove";
    entry: SavedJob;
  } | null>(null);

  function changeSavedJob(action: "save" | "remove", entry: SavedJob) {
    const succeeded =
      action === "save" ? saveJob(entry) : removeSavedJob(entry.jobId);
    const result = action === "save" ? "saved" : "removed";
    setMessage(
      succeeded
        ? `${job.title} ${result}.`
        : "Couldn’t update saved jobs. Check your browser storage and try again.",
    );
    return succeeded;
  }

  function toggle() {
    const action = savedJob ? "remove" : "save";
    const entry = savedJob ?? { ...job, savedAt: new Date().toISOString() };
    if (changeSavedJob(action, entry)) {
      setUndo({ action: savedJob ? "save" : "remove", entry });
    }
  }

  function undoChange() {
    if (undo && changeSavedJob(undo.action, undo.entry)) {
      toggleRef.current?.focus();
      setUndo(null);
    }
  }

  const canUndo =
    undo &&
    (undo.action === "save"
      ? !savedJob
      : savedJob?.savedAt === undo.entry.savedAt);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button
        ref={toggleRef}
        type="button"
        variant="outline"
        className="aria-pressed:bg-accent"
        aria-label={`Save ${job.title} at ${job.employerName}`}
        aria-pressed={Boolean(savedJob)}
        disabled={status === "loading"}
        onClick={toggle}
      >
        <Bookmark
          aria-hidden="true"
          fill={savedJob ? "currentColor" : "none"}
        />
        Save
      </Button>
      <p role="status" className="text-sm text-muted [overflow-wrap:anywhere]">
        {message}
      </p>
      {canUndo && (
        <Button
          type="button"
          variant="ghost"
          className="underline underline-offset-4"
          aria-label={`Undo ${undo.action === "save" ? "removing" : "saving"} ${job.title} at ${job.employerName}`}
          onClick={undoChange}
        >
          Undo
        </Button>
      )}
    </div>
  );
}
