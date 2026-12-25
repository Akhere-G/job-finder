import type { ReactNode } from "react";
import { ScoutIllustration, type ScoutMood } from "./scout-illustration";

type EmptyStateProps = {
  title: ReactNode;
  headingLevel?: 1 | 2 | 3;
  mood?: ScoutMood;
  children?: ReactNode;
  actions?: ReactNode;
};

function EmptyState({
  title,
  headingLevel = 2,
  mood = "rest",
  children,
  actions,
}: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;

  return (
    <div
      data-slot="empty-state"
      className="grid justify-items-center gap-1.5 pt-7 pb-2 text-center"
    >
      <ScoutIllustration mood={mood} />
      <Heading className="mt-2.5 max-w-[30ch] text-[1.75rem] leading-tight font-extrabold tracking-[-0.03em]">
        {title}
      </Heading>
      {children}
      {actions ? (
        <div className="mt-2.5 flex flex-wrap justify-center gap-2.5">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export { EmptyState };
