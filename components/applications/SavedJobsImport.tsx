"use client";

import { useState, useSyncExternalStore } from "react";
import ModalDialog from "@/components/ui/modal-dialog";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import {
  clearSavedJobs,
  getServerSavedJobs,
  readSavedJobs,
  subscribeToSavedJobs,
} from "@/lib/jobs/saved-jobs";
import { importSavedJobs, type ImportResult } from "./application-requests";

const DISMISSED_KEY = "buzzscout:saved-jobs-import:dismissed";

function wasDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

function rememberDismissal(): void {
  try {
    window.sessionStorage.setItem(DISMISSED_KEY, "true");
  } catch {
    return;
  }
}

export function hasPendingSavedJobsImport(): boolean {
  const snapshot = readSavedJobs();
  return (
    snapshot.status === "ready" && snapshot.jobs.length > 0 && !wasDismissed()
  );
}

function countOf(count: number): string {
  return `${count} saved ${count === 1 ? "job" : "jobs"}`;
}

function describeImport({
  imported,
  alreadySaved,
  ignored,
}: ImportResult): string {
  const parts = [`Imported ${countOf(imported)}.`];
  if (alreadySaved > 0) {
    parts.push(`${countOf(alreadySaved)} already in your account.`);
  }
  if (ignored > 0) parts.push(`${countOf(ignored)} could not be imported.`);
  return parts.join(" ");
}

type SavedJobsImportProps = {
  autoOpen: boolean;
  onImported?: () => void;
};

export function SavedJobsImport({
  autoOpen,
  onImported,
}: SavedJobsImportProps) {
  const snapshot = useSyncExternalStore(
    subscribeToSavedJobs,
    readSavedJobs,
    getServerSavedJobs,
  );
  const [openedByPerson, setOpenedByPerson] = useState(false);
  const [closed, setClosed] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [outcome, setOutcome] = useState("");

  const jobs = snapshot.jobs;
  const hasJobs = snapshot.status === "ready" && jobs.length > 0;
  const isOpen =
    hasJobs && (openedByPerson || (autoOpen && !closed && !wasDismissed()));

  function close() {
    if (isImporting) return;
    rememberDismissal();
    setClosed(true);
    setOpenedByPerson(false);
    setFailed(false);
  }

  async function confirm() {
    setIsImporting(true);
    setFailed(false);
    const result = await importSavedJobs(jobs.map(({ jobId }) => jobId));
    setIsImporting(false);
    if (!result) {
      setFailed(true);
      return;
    }
    clearSavedJobs();
    setClosed(true);
    setOpenedByPerson(false);
    setOutcome(describeImport(result));
    onImported?.();
  }

  return (
    <>
      <p role="status" className="basis-full text-sm text-muted not-empty:py-2">
        {outcome}
      </p>

      {hasJobs && !autoOpen && (
        <Banner
          tone="info"
          role={null}
          className="mb-4"
          actions={
            <Button
              type="button"
              size="sm"
              onClick={() => setOpenedByPerson(true)}
            >
              Import saved jobs
            </Button>
          }
        >
          <p>You have {countOf(jobs.length)} in this browser.</p>
        </Banner>
      )}

      {isOpen && (
        <ModalDialog title="Import your saved jobs" onClose={close}>
          <p>
            Add the jobs you saved in this browser to your account. Nothing is
            imported until you choose Import.
          </p>
          <ul className="grid gap-1 pl-5" role="list">
            {jobs.map(({ jobId, title, employerName }) => (
              <li key={jobId} className="list-disc">
                {title} at {employerName}
              </li>
            ))}
          </ul>
          {failed && (
            <p role="alert" className="text-sm text-destructive">
              Couldn’t import your saved jobs. Try again.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isImporting} onClick={confirm}>
              Import
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isImporting}
              onClick={close}
            >
              Not now
            </Button>
          </div>
        </ModalDialog>
      )}
    </>
  );
}
