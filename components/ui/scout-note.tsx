import type { ReactNode } from "react";
import { ScoutIllustration } from "./scout-illustration";

function ScoutNote({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="scout-note"
      className="flex items-center gap-3.5 rounded-lg bg-primary-wash p-3.5"
    >
      <div className="flex-none">
        <ScoutIllustration size={80} mood="happy" />
      </div>
      <p className="text-[0.9375rem]">{children}</p>
    </div>
  );
}

export { ScoutNote };
