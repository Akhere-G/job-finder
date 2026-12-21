import { Check } from "lucide-react";
import type { ReactNode } from "react";

export default function AuthPanel({
  isSuccess = false,
  children,
}: {
  isSuccess?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role={isSuccess ? "status" : undefined}
      className="grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8"
    >
      {isSuccess && (
        <div className="grid size-11 place-items-center rounded-full border border-divider bg-accent">
          <Check aria-hidden="true" />
        </div>
      )}
      {children}
    </div>
  );
}
