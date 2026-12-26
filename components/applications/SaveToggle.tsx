"use client";

import { Bookmark } from "lucide-react";
import { useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import type {
  ApplicationStatus,
  ApplicationSummary,
} from "@/lib/domain/application-transitions";
import { saveApplicationChange } from "./application-requests";

type SaveToggleProps = {
  jobId: string;
  title: string;
  employerName: string;
  application: ApplicationSummary | null;
};

type SaveControlProps = {
  title: string;
  employerName: string;
  saved: boolean;
  disabled: boolean;
  message: string;
  undoLabel: string | null;
  toggleRef: Ref<HTMLButtonElement>;
  onToggle: () => void;
  onUndo: () => void;
};

function SaveControl({
  title,
  employerName,
  saved,
  disabled,
  message,
  undoLabel,
  toggleRef,
  onToggle,
  onUndo,
}: SaveControlProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button
        ref={toggleRef}
        type="button"
        variant="secondary"
        className="aria-pressed:border-sage-ink/40 aria-pressed:bg-sage aria-pressed:text-sage-ink"
        aria-label={`Save ${title} at ${employerName}`}
        aria-pressed={saved}
        disabled={disabled}
        onClick={onToggle}
      >
        <Bookmark aria-hidden="true" fill={saved ? "currentColor" : "none"} />
        Save
      </Button>
      <p role="status" className="text-sm text-muted [overflow-wrap:anywhere]">
        {message}
      </p>
      {undoLabel && (
        <Button
          type="button"
          variant="ghost"
          className="underline underline-offset-4"
          aria-label={`${undoLabel} ${title} at ${employerName}`}
          onClick={onUndo}
        >
          Undo
        </Button>
      )}
    </div>
  );
}

export function SaveToggle({ application, ...job }: SaveToggleProps) {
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
