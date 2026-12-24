import { Bookmark } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";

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

export function SaveControl({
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
