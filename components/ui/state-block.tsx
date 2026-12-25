import type { ReactNode } from "react";
import { ScoutIllustration, type ScoutMood } from "./scout-illustration";

const SCOUT_SIZE = 150;

type StateBlockProps = {
  title: ReactNode;
  mood?: ScoutMood;
  headingLevel?: 1 | 2 | 3;
  role?: "status" | "alert";
  children?: ReactNode;
  actions?: ReactNode;
};

function StateBlock({
  title,
  mood = "rest",
  headingLevel = 2,
  role,
  children,
  actions,
}: StateBlockProps) {
  const Heading = `h${headingLevel}` as const;

  return (
    <div
      role={role}
      data-slot="state-block"
      className="grid justify-items-center gap-2.5 px-6 py-12 text-center"
    >
      <ScoutIllustration mood={mood} size={SCOUT_SIZE} />
      <Heading className="text-xl leading-tight font-extrabold tracking-[-0.015em]">
        {title}
      </Heading>
      {children ? (
        <p className="max-w-[46ch] text-[0.9375rem] text-muted">{children}</p>
      ) : null}
      {actions ? (
        <div className="mt-1.5 flex flex-wrap justify-center gap-2.5">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export { StateBlock };
