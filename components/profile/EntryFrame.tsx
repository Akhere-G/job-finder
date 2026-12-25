import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function EntryActions({
  name,
  isOpen,
  onToggle,
  onRemove,
}: {
  name: string;
  isOpen: boolean;
  onToggle: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="secondary"
        aria-expanded={isOpen}
        aria-label={isOpen ? `Done editing ${name}` : `Edit ${name}`}
        onClick={onToggle}
      >
        {isOpen ? "Done" : "Edit"}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="quiet"
        aria-label={`Remove ${name}`}
        onClick={onRemove}
      >
        Remove
      </Button>
    </div>
  );
}

export function EntrySummary({
  heading,
  meta,
  description,
  skills,
}: {
  heading: string;
  meta?: string;
  description: string;
  skills: string[];
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-bold [overflow-wrap:anywhere]">{heading}</h3>
        {meta ? <p className="text-sm text-muted">{meta}</p> : null}
      </div>
      {description ? (
        <p className="text-sm [overflow-wrap:anywhere] whitespace-pre-line">
          {description}
        </p>
      ) : null}
      {skills.length > 0 ? (
        <ul role="list" aria-label="Skills" className="flex flex-wrap gap-1.5">
          {skills.map((skill) => (
            <li
              key={skill}
              className="rounded-full border border-divider px-2.5 py-0.5 text-sm"
            >
              {skill}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function EntryList({ children }: { children: ReactNode }) {
  return (
    <ul role="list" className="grid gap-7">
      {children}
    </ul>
  );
}
