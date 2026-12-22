import Link from "next/link";
import { JobTime, workModeLabels } from "@/app/jobs/job-presentation";
import type { SavedSearchView } from "@/lib/searches/get-saved-search";

const noticeClass = "rounded-lg border border-divider bg-surface p-4";

const RUN_NOTICES = {
  pending: "Your first results are being prepared. Check back in a moment.",
  running: "Your first results are being prepared. Check back in a moment.",
  failed: "We couldn’t finish this search. Try again later.",
  superseded: "This run was replaced by a newer one.",
} as const;

function Matches({ matches }: { matches: SavedSearchView["matches"] }) {
  return (
    <ol className="grid gap-4" aria-label="Ranked jobs" role="list">
      {matches.map((match) => (
        <li
          key={match.jobId}
          className="grid gap-2 rounded-xl border border-divider bg-surface p-4 sm:p-6"
        >
          <h3 className="text-xl leading-tight font-bold sm:text-2xl">
            {match.title}
          </h3>
          <p className="font-semibold">{match.employerName}</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
            <span>{match.location || "Location not stated"}</span>
            <span>{workModeLabels[match.workMode]}</span>
          </p>
          {match.reasons.length > 0 && (
            <ul className="list-disc ps-5 text-sm">
              {match.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
          {match.missingInformation.length > 0 && (
            <div>
              <h4 className="font-semibold">Missing information</h4>
              <ul className="list-disc ps-5 text-sm">
                {match.missingInformation.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </div>
          )}
          <Link
            className="inline-flex min-h-11 items-center justify-self-start font-semibold underline underline-offset-4"
            href={`/jobs/${match.jobId}`}
            prefetch={false}
          >
            View job
            <span className="sr-only">
              {" "}
              for {match.title} at {match.employerName}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

export default function SavedSearchResults({
  latestRun,
  matches,
}: Pick<SavedSearchView, "latestRun" | "matches">) {
  if (!latestRun) {
    return (
      <p className={noticeClass} role="status">
        This search has not run yet.
      </p>
    );
  }
  if (latestRun.status !== "complete") {
    return (
      <p className={noticeClass} role="status">
        {RUN_NOTICES[latestRun.status]}
      </p>
    );
  }

  return (
    <>
      <h2 className="text-2xl leading-tight font-bold">Latest results</h2>
      <div
        className="flex flex-wrap gap-x-5 gap-y-1 border-t border-divider pt-4 text-muted"
        role="status"
      >
        <strong className="text-foreground">
          {matches.length} {matches.length === 1 ? "result" : "results"}
        </strong>
        {latestRun.completedAt && (
          <span>
            Checked <JobTime value={latestRun.completedAt.toISOString()} />
          </span>
        )}
      </div>
      {latestRun.partialCoverage && (
        <p className={noticeClass} role="status">
          Some employers couldn’t be checked just now.
        </p>
      )}
      {matches.length > 0 ? (
        <Matches matches={matches} />
      ) : (
        <p className={noticeClass} role="status">
          No roles meet all your criteria yet. Try broadening a filter.
        </p>
      )}
    </>
  );
}
