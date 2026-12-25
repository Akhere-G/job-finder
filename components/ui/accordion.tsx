import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";

type CountTone = "default" | "new";

type AccordionProps = {
  title: ReactNode;
  meta?: ReactNode;
  count?: ReactNode;
  countTone?: CountTone;
  defaultOpen?: boolean;
  className?: string;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
};

const COUNT_TONES: Record<CountTone, string> = {
  default: "border-divider bg-accent",
  new: "border-primary-soft bg-primary-soft",
};

function Accordion({
  title,
  meta,
  count,
  countTone = "default",
  defaultOpen = false,
  className,
  onOpenChange,
  children,
}: AccordionProps) {
  return (
    <details
      data-slot="accordion"
      open={defaultOpen}
      onToggle={
        onOpenChange
          ? (event) => onOpenChange(event.currentTarget.open)
          : undefined
      }
      className={cn(
        "group min-w-0 [&+&]:border-t [&+&]:border-divider first:[&>summary]:rounded-t-[0.8125rem] last:[&:not([open])>summary]:rounded-b-[0.8125rem]",
        className,
      )}
    >
      <summary className="flex min-h-15 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 group-open:border-b group-open:border-divider-soft hover:bg-primary-wash sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="text-[1.0625rem] font-bold">{title}</span>
        {meta ? <span className="text-sm text-muted">{meta}</span> : null}
        <span className="ml-auto flex items-center gap-3">
          {count ? (
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[0.8125rem] font-semibold whitespace-nowrap",
                COUNT_TONES[countTone],
              )}
            >
              {count}
            </span>
          ) : null}
          <ChevronDown
            aria-hidden="true"
            className="size-5 text-muted transition-transform group-open:rotate-180"
          />
        </span>
      </summary>
      {children}
    </details>
  );
}

export { Accordion };
