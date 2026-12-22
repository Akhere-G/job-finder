import Link from "next/link";
import { JobTime } from "@/app/jobs/job-presentation";

type HistoryEntry = {
  id: string;
  status: "pending" | "running" | "complete" | "failed" | "superseded";
  requestedAt: string;
  resultCount: number | null;
  isLatest: boolean;
};

const STATUS_LABELS = {
  pending: "In progress",
  running: "In progress",
  failed: "Failed",
  superseded: "Superseded",
} as const;

function outcomeLabel({ status, resultCount }: HistoryEntry): string {
  if (status !== "complete") return STATUS_LABELS[status];
  const count = resultCount ?? 0;
  return `${count} ${count === 1 ? "result" : "results"}`;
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
    <ol className="divide-y divide-divider" role="list" aria-label="Past runs">
      {runs.map((run) => (
        <li
          key={run.id}
          className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3"
        >
          <JobTime value={run.requestedAt} />
          <span>{outcomeLabel(run)}</span>
          {run.isLatest && <strong>Latest</strong>}
          <Link
            className="inline-flex min-h-11 items-center underline underline-offset-4 sm:ms-auto"
            href={`/searches/${searchId}/runs/${run.id}`}
            prefetch={false}
          >
            View run
            <span className="sr-only">
              {" "}
              from <JobTime value={run.requestedAt} />
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
