import { useId, type ReactNode } from "react";

export function ClosedRolesGroup({
  count,
  note,
  children,
}: {
  count: number;
  note?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  if (count === 0) return null;

  return (
    <section aria-labelledby={headingId} className="mt-7">
      <h2 id={headingId} className="text-lg font-extrabold">
        Closed roles ({count})
      </h2>
      {note && <p className="mb-2 text-sm text-muted">{note}</p>}
      {children}
    </section>
  );
}
