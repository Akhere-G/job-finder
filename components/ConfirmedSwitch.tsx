"use client";

import { useId, useState } from "react";

export type SwitchSave =
  { kind: "saved"; checked: boolean } | { kind: "failed"; message: string };

const SWITCH_CLASS =
  "relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-muted bg-surface transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-muted before:transition-transform checked:border-sage-ink checked:bg-sage checked:before:translate-x-5 checked:before:bg-sage-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none motion-reduce:before:transition-none";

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
      <div className="flex items-center justify-between gap-3 border-y border-divider py-1.5">
        <label htmlFor={id} className="min-w-0 py-2.5 font-bold">
          {label}
        </label>
        <input
          id={id}
          type="checkbox"
          className={SWITCH_CLASS}
          checked={checked}
          disabled={disabled || pending}
          aria-busy={pending}
          aria-describedby={hint ? hintId : undefined}
          onChange={(event) => void change(event.target.checked)}
        />
      </div>
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      <p role="status" className="text-sm">
        {pending ? "Saving…" : notice}
      </p>
      {failure && (
        <p role="alert" className="text-sm text-error">
          {failure}
        </p>
      )}
    </div>
  );
}
