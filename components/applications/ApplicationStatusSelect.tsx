"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "@/lib/domain/application-transitions";
import { APPLICATION_STATUS_LABELS } from "./application-labels";
import { saveApplicationChange } from "./application-requests";

type ApplicationStatusSelectProps = {
  jobId: string;
  title: string;
  employerName: string;
  status: ApplicationStatus;
  onStatusChange?: (status: ApplicationStatus) => void;
};

function toStatus(value: string): ApplicationStatus | undefined {
  return APPLICATION_STATUSES.find((status) => status === value);
}

export function ApplicationStatusSelect({
  jobId,
  title,
  employerName,
  status: initialStatus,
  onStatusChange,
}: ApplicationStatusSelectProps) {
  const selectId = useId();
  const [status, setStatus] = useState(initialStatus);
  const [message, setMessage] = useState("");
  const [undoStatus, setUndoStatus] = useState<ApplicationStatus | null>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  async function change(event: ChangeEvent<HTMLSelectElement>) {
    const next = toStatus(event.target.value);
    if (!next || next === status) return;

    const previous = status;
    setStatus(next);
    setMessage("");
    setUndoStatus(null);
    const saved = await saveApplicationChange(jobId, { status: next });
    if (saved) {
      onStatusChange?.(next);
      setUndoStatus(previous);
      setMessage(`Status updated to ${APPLICATION_STATUS_LABELS[next]}.`);
      return;
    }
    setStatus(previous);
    setMessage(`Couldn’t update the status for ${title}. Try again.`);
  }

  async function undo() {
    if (!undoStatus) return;
    const restored = undoStatus;
    const saved = await saveApplicationChange(jobId, { status: restored });
    if (!saved) {
      setMessage(`Couldn’t restore the status for ${title}. Try again.`);
      return;
    }
    setStatus(restored);
    onStatusChange?.(restored);
    setUndoStatus(null);
    setMessage(`Status restored to ${APPLICATION_STATUS_LABELS[restored]}.`);
    selectRef.current?.focus();
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <label htmlFor={selectId} className="sr-only">
        Status
      </label>
      <NativeSelect
        ref={selectRef}
        id={selectId}
        aria-label={`Application status for ${title} at ${employerName}`}
        value={status}
        onChange={change}
      >
        {APPLICATION_STATUSES.map((value) => (
          <NativeSelectOption key={value} value={value}>
            {APPLICATION_STATUS_LABELS[value]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <p role="status" className="text-sm text-muted [overflow-wrap:anywhere]">
        {message}
      </p>
      {undoStatus && (
        <Button
          type="button"
          variant="ghost"
          className="underline underline-offset-4"
          aria-label={`Undo status change for ${title} at ${employerName}`}
          onClick={undo}
        >
          Undo
        </Button>
      )}
    </div>
  );
}
