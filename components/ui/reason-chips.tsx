import { cn } from "cn";

type ReasonChipsProps = {
  reasons: string[];
  label?: string;
  className?: string;
};

function ReasonChips({ reasons, label, className }: ReasonChipsProps) {
  if (reasons.length === 0) return null;

  return (
    <ul
      role="list"
      aria-label={label}
      data-slot="reason-chips"
      className={cn("m-0 flex list-none flex-wrap gap-1.5 p-0", className)}
    >
      {reasons.map((reason, index) => (
        <li
          key={`${reason}-${index}`}
          className="rounded-full bg-accent px-2.5 py-0.5 text-[0.8125rem] font-semibold text-sage-ink [overflow-wrap:anywhere]"
        >
          {reason}
        </li>
      ))}
    </ul>
  );
}

export { ReasonChips };
