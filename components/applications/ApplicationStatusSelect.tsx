"use client";

import { useId, useState, type ChangeEvent } from "react";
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
};

function toStatus(value: string): ApplicationStatus | undefined {
  return APPLICATION_STATUSES.find((status) => status === value);
}

export function ApplicationStatusSelect({
  jobId,
  title,
  employerName,
  status: initialStatus,
}: ApplicationStatusSelectProps) {
  const selectId = useId();
  const [status, setStatus] = useState(initialStatus);
  const [message, setMessage] = useState("");

  async function change(event: ChangeEvent<HTMLSelectElement>) {
    const next = toStatus(event.target.value);
    if (!next || next === status) return;

    const previous = status;
    setStatus(next);
    setMessage("");
    const saved = await saveApplicationChange(jobId, { status: next });
    if (saved) {
      setMessage(`Status updated to ${APPLICATION_STATUS_LABELS[next]}.`);
      return;
    }
    setStatus(previous);
    setMessage(`Couldn’t update the status for ${title}. Try again.`);
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <label htmlFor={selectId} className="text-sm font-semibold">
        Status
      </label>
      <NativeSelect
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
    </div>
  );
}
