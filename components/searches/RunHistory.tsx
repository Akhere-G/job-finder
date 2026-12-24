import Link from "next/link";
import { JobTime } from "@/app/jobs/job-presentation";
import { Badge } from "@/components/ui/badge";
import { matchCount } from "./match-count";

type HistoryEntry = {
  id: string;
  status: "pending" | "running" | "complete" | "failed" | "superseded";
  requestedAt: string;
  resultCount: number | null;
  isLatest: boolean;
};

const OUTCOMES = {
  pending: { label: "In progress", tone: "outline" },
  running: { label: "In progress", tone: "outline" },
  complete: { label: "Complete", tone: "sage" },
  failed: { label: "Failed", tone: "red" },
  superseded: { label: "Superseded", tone: "grey" },
} as const;

function Outcome({ status, resultCount }: HistoryEntry) {
  const { label, tone } = OUTCOMES[status];
  const text =
    status === "complete"
      ? `${label} · ${matchCount(resultCount ?? 0)}`
      : label;
  return <Badge tone={tone}>{text}</Badge>;
}

export function RunHistory({
  searchId,
  runs,
}: {
  searchId: string;
  runs: HistoryEntry[];
}) {
  if (runs.length === 0) return <p className="text-muted">No runs yet.</p>;

  return (
    <ol role="list" aria-label="Past runs">
      {runs.map((run) => (
        <li
          key={run.id}
          className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 border-t border-divider py-1.5"
        >
          <span className="flex flex-wrap items-center gap-x-2">
            <Link
              className="inline-flex min-h-11 items-center font-bold"
              href={`/searches/${searchId}/runs/${run.id}`}
              prefetch={false}
            >
              <span className="sr-only">View run from </span>
              <JobTime value={run.requestedAt} />
            </Link>
            {run.isLatest && (
              <span className="text-sm font-semibold text-muted">Latest</span>
            )}
          </span>
          <Outcome {...run} />
        </li>
      ))}
    </ol>
  );
}
