"use client";

import { useEffect, useRef } from "react";
import { Banner } from "@/components/ui/banner";

export type FieldProblem = { id: string; label: string; message: string };

export function ErrorSummary({
  problems,
  attempt,
  purpose = "to see jobs",
}: {
  problems: FieldProblem[];
  attempt: number;
  purpose?: string;
}) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const focusedAttempt = useRef(0);
  const count = problems.length;

  useEffect(() => {
    if (attempt === focusedAttempt.current || !summaryRef.current) return;
    focusedAttempt.current = attempt;
    summaryRef.current.focus();
  }, [attempt, count]);

  if (count === 0) return null;

  return (
    <div
      ref={summaryRef}
      tabIndex={-1}
      role="alert"
      className="outline-none focus-visible:outline-3"
    >
      <Banner tone="error" role={null}>
        <p className="font-bold">
          Fix {count} {count === 1 ? "field" : "fields"} {purpose}:
        </p>
        <ul className="mt-1 list-disc ps-4.5">
          {problems.map((problem) => (
            <li key={problem.id}>
              <a
                href={`#${problem.id}`}
                className="underline underline-offset-4"
              >
                {problem.label} — {problem.message}
              </a>
            </li>
          ))}
        </ul>
      </Banner>
    </div>
  );
}
