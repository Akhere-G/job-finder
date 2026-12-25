"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { saveApplicationChange } from "@/components/applications/application-requests";
import type {
  ApplicationStatus,
  ApplicationSummary,
} from "@/lib/domain/application-transitions";
import {
  getServerSavedJobs,
  readSavedJobs,
  removeSavedJob,
  saveJob,
  subscribeToSavedJobs,
  type SavedJob,
} from "@/lib/jobs/saved-jobs";
import { SaveControl } from "./save-control";

type JobToSave = Omit<SavedJob, "savedAt">;

type SaveToggleProps = JobToSave & {
  account?: { application: ApplicationSummary | null };
};

function LocalSaveToggle(job: JobToSave) {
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
    <SaveControl
      title={job.title}
      employerName={job.employerName}
      saved={Boolean(savedJob)}
      disabled={status === "loading"}
      message={message}
      undoLabel={
        canUndo
          ? `Undo ${undo.action === "save" ? "removing" : "saving"}`
          : null
      }
      toggleRef={toggleRef}
      onToggle={toggle}
      onUndo={undoChange}
    />
  );
}

function AccountSaveToggle({
  job,
  application,
}: {
  job: JobToSave;
  application: ApplicationSummary | null;
}) {
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<ApplicationStatus | null>(
    application?.status ?? null,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [undo, setUndo] = useState<{
    restore: ApplicationStatus | null;
    label: "Undo saving" | "Undo removing";
  } | null>(null);

  async function changeStatus(
    next: ApplicationStatus | null,
  ): Promise<boolean> {
    const previous = status;
    setStatus(next);
    setIsSaving(true);
    const saved = await saveApplicationChange(job.jobId, { status: next });
    setIsSaving(false);
    if (saved) {
      setMessage(
        next === null ? `${job.title} removed.` : `${job.title} saved.`,
      );
      return true;
    }
    setStatus(previous);
    setMessage(
      next === null
        ? `Couldn’t remove ${job.title}. Try again.`
        : `Couldn’t save ${job.title}. Try again.`,
    );
    return false;
  }

  async function toggle() {
    const previous = status;
    const next = previous === null ? "saved" : null;
    setUndo(null);
    if (await changeStatus(next)) {
      setUndo({
        restore: previous,
        label: next === null ? "Undo removing" : "Undo saving",
      });
    }
  }

  async function undoChange() {
    if (!undo) return;
    if (await changeStatus(undo.restore)) {
      toggleRef.current?.focus();
      setUndo(null);
    }
  }

  return (
    <SaveControl
      title={job.title}
      employerName={job.employerName}
      saved={status !== null}
      disabled={isSaving}
      message={message}
      undoLabel={undo?.label ?? null}
      toggleRef={toggleRef}
      onToggle={toggle}
      onUndo={undoChange}
    />
  );
}

export function SaveToggle({ account, ...job }: SaveToggleProps) {
  if (account) {
    return <AccountSaveToggle job={job} application={account.application} />;
  }
  return <LocalSaveToggle {...job} />;
}
