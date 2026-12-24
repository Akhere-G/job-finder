import { useId, type ReactNode } from "react";
import { cn } from "cn";

type HeadingLevel = 2 | 3 | 4 | 5 | 6;

type SectionRowProps = {
  heading: ReactNode;
  headingLevel?: HeadingLevel;
  className?: string;
  children: ReactNode;
};

function SectionRow({
  heading,
  headingLevel = 2,
  className,
  children,
}: SectionRowProps) {
  const Heading = `h${headingLevel}` as const;
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      data-slot="section-row"
      className={cn(
        "grid grid-cols-[minmax(0,1fr)] gap-2 border-t border-divider py-4.5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6",
        className,
      )}
    >
      <Heading
        id={headingId}
        className="m-0 text-row-title font-extrabold tracking-[-0.015em]"
      >
        {heading}
      </Heading>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export { SectionRow };
