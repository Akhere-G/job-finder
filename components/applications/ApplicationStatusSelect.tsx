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
import {
  APPLICATION_STATUS_LABELS,
  NOT_TRACKED_LABEL,
} from "./application-labels";
import { saveApplicationChange } from "./application-requests";

type ApplicationStatusSelectProps = {
  jobId: string;
  title: string;
  employerName: string;
  status: ApplicationStatus | null;
  onStatusChange?: (status: ApplicationStatus | null) => void;
};

type TrackedStatus = ApplicationStatus | null;

const NOT_TRACKED_VALUE = "";

function toStatus(value: string): TrackedStatus | undefined {
  if (value === NOT_TRACKED_VALUE) return null;
  return APPLICATION_STATUSES.find((status) => status === value);
}

function statusLabel(status: TrackedStatus): string {
  return status === null
    ? NOT_TRACKED_LABEL
    : APPLICATION_STATUS_LABELS[status];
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
  const [undo, setUndo] = useState<{ status: TrackedStatus } | null>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  async function change(event: ChangeEvent<HTMLSelectElement>) {
    const next = toStatus(event.target.value);
    if (next === undefined || next === status) return;

    const previous = status;
    setStatus(next);
    setMessage("");
    setUndo(null);
    const saved = await saveApplicationChange(jobId, { status: next });
    if (saved) {
      onStatusChange?.(next);
      setUndo({ status: previous });
      setMessage(`Status updated to ${statusLabel(next)}.`);
      return;
    }
    setStatus(previous);
    setMessage(`Couldn’t update the status for ${title}. Try again.`);
  }

  async function undoChange() {
    if (!undo) return;
    const restored = undo.status;
    const saved = await saveApplicationChange(jobId, { status: restored });
    if (!saved) {
      setMessage(`Couldn’t restore the status for ${title}. Try again.`);
      return;
    }
    setStatus(restored);
    onStatusChange?.(restored);
    setUndo(null);
    setMessage(`Status restored to ${statusLabel(restored)}.`);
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
        value={status ?? NOT_TRACKED_VALUE}
        onChange={change}
      >
        <NativeSelectOption value={NOT_TRACKED_VALUE}>
          {NOT_TRACKED_LABEL}
        </NativeSelectOption>
        {APPLICATION_STATUSES.map((value) => (
          <NativeSelectOption key={value} value={value}>
            {APPLICATION_STATUS_LABELS[value]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <p role="status" className="text-sm text-muted [overflow-wrap:anywhere]">
        {message}
      </p>
      {undo && (
        <Button
          type="button"
          variant="ghost"
          className="underline underline-offset-4"
          aria-label={`Undo status change for ${title} at ${employerName}`}
          onClick={undoChange}
        >
          Undo
        </Button>
      )}
    </div>
  );
}
