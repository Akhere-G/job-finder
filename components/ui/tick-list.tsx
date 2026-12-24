import { Check } from "lucide-react";
import { cn } from "cn";

type TickItem = { title: string; body: string };

function TickList({
  items,
  className,
}: {
  items: TickItem[];
  className?: string;
}) {
  return (
    <ul
      role="list"
      data-slot="tick-list"
      className={cn("grid gap-3.5", className)}
    >
      {items.map((item) => (
        <li key={item.title} className="flex gap-3">
          <span
            aria-hidden="true"
            className="inline-flex size-7 flex-none items-center justify-center rounded-full bg-primary-soft"
          >
            <Check className="size-3.5" strokeWidth={3.2} />
          </span>
          <p>
            <b>{item.title}</b>
            <br />
            <span className="text-muted">{item.body}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}

export { TickList, type TickItem };
