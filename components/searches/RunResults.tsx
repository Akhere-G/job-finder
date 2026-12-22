import Link from "next/link";
import {
  JobTime,
  salaryLabel,
  workModeLabels,
} from "@/app/jobs/job-presentation";
import { SaveToggle } from "@/app/saved/save-toggle";
import { ApplicationStatusSelect } from "@/components/applications/ApplicationStatusSelect";
import type { RunResult } from "@/lib/searches/run-results";

type RunStatus = "pending" | "running" | "complete" | "failed" | "superseded";

type RunResultsProps = {
  results: RunResult[];
  resultsRun: { completedAt: string | null; partialCoverage: boolean } | null;
  newestRun: { status: RunStatus } | null;
};

const noticeClass = "rounded-lg border border-divider bg-surface p-4";

const UPDATING_NOTICE =
  "Updating your matches. You can check your previous results while you wait.";
const FIRST_RESULTS_NOTICE =
  "Your first results are being prepared. Check back in a moment.";

function newerRunNotice(status: RunStatus, hasResults: boolean): string | null {
  if (status === "pending" || status === "running") {
    return hasResults ? UPDATING_NOTICE : FIRST_RESULTS_NOTICE;
  }
  if (status === "failed") {
    return hasResults
      ? "The latest run couldn’t finish. Showing your previous results."
      : "We couldn’t finish this search. Try again later.";
  }
  if (status === "superseded") return "This run was replaced by a newer run.";
  return null;
}

function ResultCard({ result }: { result: RunResult }) {
  const { company, application } = result;
  return (
    <li className="grid gap-2 rounded-xl border border-divider bg-surface p-4 sm:p-6">
      <h3 className="text-xl leading-tight font-bold sm:text-2xl">
        {result.title}
      </h3>
      <p className="font-semibold">{company.name}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <span>{result.location || "Location not stated"}</span>
        <span>{workModeLabels[result.workMode]}</span>
        <span>{salaryLabel(result.salary)}</span>
      </p>
      {result.jobClosed && <p className="font-semibold">Role closed</p>}
      <div className="rounded-lg bg-accent p-3">
        <h4 className="font-semibold">{result.fitSummary}</h4>
        {result.reasons.length > 0 && (
          <ul className="list-disc ps-5 text-sm">
            {result.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        )}
      </div>
      {result.missingInformation.length > 0 && (
        <div>
          <h4 className="font-semibold">Missing information</h4>
          <ul className="list-disc ps-5 text-sm">
            {result.missingInformation.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-divider pt-3">
        <Link
          className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
          href={`/jobs/${result.jobId}`}
          prefetch={false}
        >
          View job
          <span className="sr-only">
            {" "}
            for {result.title} at {company.name}
          </span>
        </Link>
        <SaveToggle
          jobId={result.jobId}
          title={result.title}
          employerName={company.name}
          account={{ application }}
        />
        <ApplicationStatusSelect
          jobId={result.jobId}
          title={result.title}
          employerName={company.name}
          status={application?.status ?? "not_applied"}
        />
      </div>
    </li>
  );
}

export function RunResults({
  results,
  resultsRun,
  newestRun,
}: RunResultsProps) {
  const notice = newestRun
    ? newerRunNotice(newestRun.status, resultsRun !== null)
    : null;

  if (!resultsRun) {
    return (
      <p className={noticeClass} role="status">
        {notice ?? "This search has not run yet."}
      </p>
    );
  }

  return (
    <>
      {notice && (
        <p className={noticeClass} role="status">
          {notice}
        </p>
      )}
      <div
        className="flex flex-wrap gap-x-5 gap-y-1 border-t border-divider pt-4 text-muted"
        role="status"
      >
        <strong className="text-foreground">
          {results.length} {results.length === 1 ? "result" : "results"}
        </strong>
        {resultsRun.completedAt && (
          <span>
            Checked <JobTime value={resultsRun.completedAt} />
          </span>
        )}
      </div>
      {resultsRun.partialCoverage && (
        <p className={noticeClass} role="status">
          Some employers couldn’t be checked just now.
        </p>
      )}
      {results.length > 0 ? (
        <ol className="grid gap-4" aria-label="Ranked jobs" role="list">
          {results.map((result) => (
            <ResultCard key={result.jobId} result={result} />
          ))}
        </ol>
      ) : (
        <p className={noticeClass} role="status">
          No roles meet all your criteria yet. Try broadening a filter.
        </p>
      )}
    </>
  );
}
