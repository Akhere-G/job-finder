"use client";

import { useId, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";

export type SwitchSave =
  { kind: "saved"; checked: boolean } | { kind: "failed"; message: string };

type ConfirmedSwitchProps = {
  label: string;
  hint?: string;
  initialChecked: boolean;
  disabled?: boolean;
  confirmation: (checked: boolean) => string;
  save: (checked: boolean) => Promise<SwitchSave>;
};

export default function ConfirmedSwitch({
  label,
  hint,
  initialChecked,
  disabled = false,
  confirmation,
  save,
}: ConfirmedSwitchProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const [checked, setChecked] = useState(initialChecked);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  async function change(next: boolean) {
    setPending(true);
    setNotice(null);
    setFailure(null);
    const outcome = await save(next);
    setPending(false);
    if (outcome.kind === "failed") {
      setFailure(outcome.message);
      return;
    }
    setChecked(outcome.checked);
    setNotice(confirmation(outcome.checked));
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          className="mt-2.5"
          checked={checked}
          disabled={disabled || pending}
          aria-describedby={hint ? hintId : undefined}
          onChange={(event) => void change(event.target.checked)}
        />
        <label htmlFor={id} className="min-w-0 py-2.5 text-sm leading-6">
          {label}
        </label>
      </div>
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      <p role="status" className="text-sm">
        {notice}
      </p>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
    </div>
  );
}
