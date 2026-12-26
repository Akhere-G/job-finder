"use client";

import { Bookmark } from "lucide-react";
import { useState } from "react";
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
  failed: boolean;
  onToggle: () => void;
};

function SaveControl({
  title,
  employerName,
  saved,
  disabled,
  message,
  failed,
  onToggle,
}: SaveControlProps) {
  return (
    <div className="grid justify-items-start gap-1">
      <Button
        type="button"
        variant="secondary"
        className="aria-pressed:border-sage-ink/40 aria-pressed:bg-sage aria-pressed:text-sage-ink"
        aria-label={`Save ${title} at ${employerName}`}
        aria-pressed={saved}
        disabled={disabled}
        onClick={onToggle}
      >
        <Bookmark aria-hidden="true" fill={saved ? "currentColor" : "none"} />
        {saved ? "Saved" : "Save"}
      </Button>
      <p
        role="status"
        className={
          failed ? "text-sm text-error [overflow-wrap:anywhere]" : "sr-only"
        }
      >
        {message}
      </p>
    </div>
  );
}

export function SaveToggle({ application, ...job }: SaveToggleProps) {
  const [status, setStatus] = useState<ApplicationStatus | null>(
    application?.status ?? null,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function toggle() {
    const previous = status;
    const next = previous === null ? "saved" : null;
    setStatus(next);
    setIsSaving(true);
    const saved = await saveApplicationChange(job.jobId, { status: next });
    setIsSaving(false);
    setFailed(!saved);
    if (saved) {
      setMessage(
        next === null ? `${job.title} removed.` : `${job.title} saved.`,
      );
      return;
    }
    setStatus(previous);
    setMessage(
      next === null
        ? `Couldn’t remove ${job.title}. Try again.`
        : `Couldn’t save ${job.title}. Try again.`,
    );
  }

  return (
    <SaveControl
      title={job.title}
      employerName={job.employerName}
      saved={status !== null}
      disabled={isSaving}
      message={message}
      failed={failed}
      onToggle={toggle}
    />
  );
}
