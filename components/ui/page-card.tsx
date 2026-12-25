import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "cn";

type HeadingLevel = 2 | 3 | 4;

type PageCardProps = ComponentProps<"div"> & {
  padded?: boolean;
};

function PageCard({ className, padded = true, ...props }: PageCardProps) {
  return (
    <div
      data-slot="page-card"
      className={cn(
        "min-w-0 rounded-[0.875rem] border border-divider bg-surface",
        padded && "p-4.5 sm:p-7",
        className,
      )}
      {...props}
    />
  );
}

type PageCardSectionProps = {
  heading: ReactNode;
  headingLevel?: HeadingLevel;
  lede?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
};

function PageCardSection({
  heading,
  headingLevel = 2,
  lede,
  action,
  className,
  children,
}: PageCardSectionProps) {
  const Heading = `h${headingLevel}` as const;
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      data-slot="page-card-section"
      className={cn("min-w-0 [&+&]:mt-9", className)}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Heading
          id={headingId}
          className="text-xl leading-tight font-extrabold tracking-[-0.015em]"
        >
          {heading}
        </Heading>
        {action}
      </div>
      {lede ? <p className="mb-3.5 text-sm text-muted">{lede}</p> : null}
      {children}
    </section>
  );
}

export { PageCard, PageCardSection };
