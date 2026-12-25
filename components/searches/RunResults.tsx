import {
  JobTime,
  salaryLabel,
  workModeLabels,
} from "@/app/jobs/job-presentation";
import { SaveToggle } from "@/app/saved/save-toggle";
import { ApplicationStatusSelect } from "@/components/applications/ApplicationStatusSelect";
import { JobRow } from "@/components/jobs/JobRow";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { ReasonChips } from "@/components/ui/reason-chips";
import { RowList } from "@/components/ui/row-list";
import type { RunResult } from "@/lib/searches/run-results";
import { topMatches } from "./match-count";

type RunStatus = "pending" | "running" | "complete" | "failed" | "superseded";

type RunResultsProps = {
  results: RunResult[];
  resultsRun: { completedAt: string | null; partialCoverage: boolean } | null;
  newestRun: { status: RunStatus } | null;
};

type Notice = { tone: "info" | "error"; text: string };

const UPDATING_NOTICE =
  "Updating your matches. You can check your previous results while you wait.";
const FIRST_RESULTS_NOTICE =
  "Your first results are being prepared. Check back in a moment.";
const PARTIAL_NOTICE =
  "Some employers couldn’t be checked for this run, so these results may be missing their roles.";

function newerRunNotice(status: RunStatus, hasResults: boolean): Notice | null {
  if (status === "pending" || status === "running") {
    return {
      tone: "info",
      text: hasResults ? UPDATING_NOTICE : FIRST_RESULTS_NOTICE,
    };
  }
  if (status === "failed") {
    return {
      tone: "error",
      text: hasResults
        ? "The latest run didn’t finish. Showing your previous results."
        : "This run didn’t finish, so it has no results.",
    };
  }
  if (status === "superseded") {
    return {
      tone: "info",
      text: "This run was replaced by a newer one before it finished. It has no results.",
    };
  }
  return null;
}

function NoticeBanner({ notice }: { notice: Notice }) {
  return (
    <Banner tone={notice.tone} role="status">
      <p>{notice.text}</p>
    </Banner>
  );
}

function ResultRow({ result }: { result: RunResult }) {
  const { company, application } = result;
  return (
    <JobRow
      title={result.title}
      href={`/jobs/${result.jobId}`}
      employerName={company.name}
      facts={[
        result.location || "Location not stated",
        workModeLabels[result.workMode],
        salaryLabel(result.salary),
      ]}
      reason={result.fitSummary}
      applyUrl={result.applyUrl}
      badges={result.jobClosed ? <Badge tone="red">Role closed</Badge> : null}
      trailing={
        <>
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
        </>
      }
    >
      <ReasonChips reasons={result.reasons} label="Why it fits" />
      <p className="text-[0.8125rem] text-muted">
        Last checked <JobTime value={result.lastCheckedAt.toISOString()} />
      </p>
    </JobRow>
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
      <NoticeBanner
        notice={
          notice ?? { tone: "info", text: "This search has not run yet." }
        }
      />
    );
  }

  return (
    <div className="grid gap-3">
      <p className="text-muted" role="status">
        {resultsRun.completedAt && (
          <>
            Run completed <JobTime value={resultsRun.completedAt} /> ·{" "}
          </>
        )}
        {topMatches(results.length)}
      </p>
      {notice && <NoticeBanner notice={notice} />}
      {resultsRun.partialCoverage && (
        <NoticeBanner notice={{ tone: "info", text: PARTIAL_NOTICE }} />
      )}
      {results.length > 0 ? (
        <RowList
          ordered
          label="Ranked jobs"
          className="border-y border-divider"
        >
          {results.map((result) => (
            <ResultRow key={result.jobId} result={result} />
          ))}
        </RowList>
      ) : (
        <EmptyState
          headingLevel={3}
          title="No roles meet all your criteria yet."
        >
          <p className="text-muted">Try broadening a filter.</p>
        </EmptyState>
      )}
    </div>
  );
}
