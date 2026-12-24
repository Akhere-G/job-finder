import type { ReactNode } from "react";
import { cn } from "cn";

type DescriptionListProps = {
  items: { term: string; detail: ReactNode }[];
  className?: string;
};

function DescriptionList({ items, className }: DescriptionListProps) {
  return (
    <dl data-slot="description-list" className={cn("grid", className)}>
      {items.map(({ term, detail }) => (
        <div
          key={term}
          className="grid grid-cols-[minmax(6.5rem,auto)_1fr] items-start gap-x-3.5 gap-y-1 border-t border-divider py-2.25 last:border-b"
        >
          <dt className="text-sm font-semibold text-muted">{term}</dt>
          <dd className="text-[0.9375rem] [overflow-wrap:anywhere]">
            {detail}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export { DescriptionList };
