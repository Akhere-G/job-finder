import { Check, Minus, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";
import type {
  FitCriterion,
  FitRow,
  FitVerdict,
} from "@/lib/search/explain-fit";

const CRITERION_LABELS = {
  role: "Role",
  location: "Location",
  work_mode: "Work mode",
  level: "Level",
  experience: "Experience",
  salary: "Salary",
  skills: "Skills",
} satisfies Record<FitCriterion, string>;

const VERDICTS = {
  matches: {
    label: "Matches",
    icon: <Check aria-hidden="true" className="size-3.5" strokeWidth={3.2} />,
    className: "text-sage-ink",
  },
  partial: {
    label: "Partly matches",
    icon: <Minus aria-hidden="true" className="size-3.5" strokeWidth={3} />,
    className: "text-[#5c4510]",
  },
  doesnt_match: {
    label: "Doesn't match",
    icon: <X aria-hidden="true" className="size-3.5" strokeWidth={3.2} />,
    className: "text-error",
  },
  not_stated: {
    label: "Not stated",
    icon: <Minus aria-hidden="true" className="size-3.5" strokeWidth={3} />,
    className: "text-[#4a4237]",
  },
} satisfies Record<
  FitVerdict,
  { label: string; icon: ReactNode; className: string }
>;

const CELL = "border-b border-divider px-2 py-2.5 text-left align-top";
const STACKED_CELL = "max-sm:border-0 max-sm:p-0";

export function FitTable({ rows }: { rows: FitRow[] }) {
  return (
    <table
      role="table"
      className="w-full border-collapse text-[0.9375rem] max-sm:block"
    >
      <thead role="rowgroup" className="max-sm:sr-only">
        <tr role="row" className="text-[0.8125rem] text-muted">
          <th
            role="columnheader"
            scope="col"
            className={cn(CELL, "font-semibold")}
          >
            Criterion
          </th>
          <th
            role="columnheader"
            scope="col"
            className={cn(CELL, "font-semibold")}
          >
            Result
          </th>
          <th
            role="columnheader"
            scope="col"
            className={cn(CELL, "font-semibold")}
          >
            Detail
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup" className="max-sm:block">
        {rows.map((row) => {
          const verdict = VERDICTS[row.verdict];
          return (
            <tr
              key={row.criterion}
              role="row"
              className="max-sm:grid max-sm:grid-cols-[auto_1fr] max-sm:gap-x-3 max-sm:gap-y-1 max-sm:border-b max-sm:border-divider max-sm:py-2.5"
            >
              <th
                role="rowheader"
                scope="row"
                className={cn(CELL, STACKED_CELL, "w-32 font-bold")}
              >
                {CRITERION_LABELS[row.criterion]}
              </th>
              <td role="cell" className={cn(CELL, STACKED_CELL)}>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 font-bold whitespace-nowrap",
                    verdict.className,
                  )}
                >
                  {verdict.icon}
                  {verdict.label}
                </span>
              </td>
              <td
                role="cell"
                className={cn(
                  CELL,
                  STACKED_CELL,
                  "[overflow-wrap:anywhere] max-sm:col-span-2",
                )}
              >
                {row.detail}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
