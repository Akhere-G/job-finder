import Link from "next/link";
import { connection } from "next/server";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { searchJobsAction } from "@/app/actions/search";
import { SaveToggle } from "@/app/saved/save-toggle";
import { ApplicationStatusBadge } from "@/components/applications/ApplicationStatusBadge";
import {
  CoverageLine,
  CoverageLink,
} from "@/components/catalogue/CoverageLine";
import { JobRow } from "@/components/jobs/JobRow";
import { OfflineNotice } from "@/components/OfflineNotice";
import { ResultsFocus } from "@/components/search/ResultsFocus";
import { ResultsCount } from "@/components/search/ResultsStatus";
import { SortResultsForm } from "@/components/search/SortResultsForm";
import { Banner } from "@/components/ui/banner";
import { BulletList } from "@/components/ui/bullet-list";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ReasonChips } from "@/components/ui/reason-chips";
import { RowList } from "@/components/ui/row-list";
import { Skeleton } from "@/components/ui/skeleton";
import type { ApplicationSummary } from "@/lib/domain/application-transitions";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { SearchJob } from "@/lib/search/response";
import { type ResultView, resultsHref } from "@/lib/search/result-view";
import { searchHref } from "@/lib/search/search-query";
import {
  JobTime,
  providerNames,
  salaryLabel,
  workModeLabels,
} from "./job-presentation";

const OFFLINE_MESSAGE =
  "You're offline. Reconnect to load results — your search is kept.";
const LOADING_ROWS = ["first", "second", "third"];
const WIDENING_TIPS = [
  "Add a related role, such as Software Engineer",
  "Add another work mode",
  "Lower or remove the salary floor",
];

type ApplicationStates = Record<string, ApplicationSummary> | null;

function CheckRange({ oldest, newest }: { oldest: string; newest: string }) {
  if (oldest === newest) return <JobTime value={oldest} />;

  return (
    <>
      between <JobTime value={oldest} /> and <JobTime value={newest} />
    </>
  );
}

function countLine(resultCount: number, totalCount: number) {
  if (resultCount < totalCount) {
    return `Top ${resultCount} of ${totalCount} matches`;
  }
  return `${totalCount} ${totalCount === 1 ? "match" : "matches"}`;
}

function Provenance({ job }: { job: SearchJob }) {
  return (
    <>
      Source: {providerNames[job.source]} · First seen{" "}
      <JobTime value={job.firstSeenAt} dateOnly /> · Last checked{" "}
      <JobTime value={job.lastCheckedAt} />
    </>
  );
}

function ResultRow({
  job,
  index,
  criteria,
  applicationStates,
}: {
  job: SearchJob;
  index: number;
  criteria: SearchCriteria;
  applicationStates: ApplicationStates;
}) {
  const application = applicationStates?.[job.jobId] ?? null;

  return (
    <JobRow
      title={job.title}
      href={searchHref(`/jobs/${job.jobId}`, criteria)}
      employerName={job.company.name}
      facts={[
        job.location || "Location not stated",
        workModeLabels[job.workMode],
        salaryLabel(job.salary),
      ]}
      reason={job.fitSummary}
      applyUrl={job.applyUrl}
      featured={index === 0}
      headingId={`result-${index}`}
      badges={<ApplicationStatusBadge application={application} />}
      trailing={
        <SaveToggle
          jobId={job.jobId}
          title={job.title}
          employerName={job.company.name}
          account={applicationStates ? { application } : undefined}
        />
      }
    >
      <ReasonChips reasons={job.reasons} label="Why it fits" />
      {job.collapsedCount > 0 ? (
        <p className="text-sm text-muted">
          Also listed {job.collapsedCount} more{" "}
          {job.collapsedCount === 1 ? "time" : "times"} by this employer
        </p>
      ) : null}
      <p className="text-[0.8125rem] text-muted">
        <Provenance job={job} />
      </p>
    </JobRow>
  );
}

function EditSearchLink({
  criteria,
  primary = false,
}: {
  criteria: SearchCriteria;
  primary?: boolean;
}) {
  return (
    <Button
      asChild
      variant={primary ? "primary" : "secondary"}
      size={primary ? "default" : "sm"}
    >
      <Link href={searchHref("/search", criteria)}>Edit search</Link>
    </Button>
  );
}

export function ResultsLoading() {
  return (
    <div>
      <p role="status" className="text-muted">
        Loading results…
      </p>
      {LOADING_ROWS.map((row) => (
        <div key={row} className="border-t border-divider py-4.5">
          <Skeleton className="h-5 w-2/5" />
          <Skeleton className="w-1/4" />
          <Skeleton className="w-3/5" />
        </div>
      ))}
    </div>
  );
}

export default async function JobResults({
  criteria,
  view,
}: {
  criteria: SearchCriteria;
  view: ResultView;
}) {
  await connection();
  const result = await searchJobsAction(criteria, view);
  const offline = <OfflineNotice message={OFFLINE_MESSAGE} />;
  if (!result.ok) {
    return (
      <div className="grid gap-4">
        {offline}
        <ResultsCount value="We couldn't load results." />
        <Banner
          tone="error"
          actions={
            <>
              <Button asChild size="sm">
                <a href={searchHref("/jobs", criteria)}>Try again</a>
              </Button>
              <EditSearchLink criteria={criteria} />
            </>
          }
        >
          <p>
            We couldn&apos;t load results just now. Your search is still here.
          </p>
        </Banner>
      </div>
    );
  }

  const { results } = result.data;
  const {
    resultCount,
    totalCount,
    hasMore,
    employerCount,
    oldestCheckAt,
    partialCoverage,
  } = result.meta;
  const capped = !hasMore && resultCount < totalCount;
  const applicationStates = await loadApplicationStatesAction(
    results.map((job) => job.jobId),
  );
  const checks = results.map((job) => job.lastCheckedAt).sort();
  const oldest = checks[0];
  const newest = checks.at(-1);

  return (
    <div className="grid gap-4">
      {offline}
      {partialCoverage && (
        <Banner>
          <p>
            Some employers couldn&apos;t be checked just now.
            {oldest && newest && (
              <>
                {" Showing jobs last checked "}
                <CheckRange oldest={oldest} newest={newest} />.
              </>
            )}
          </p>
        </Banner>
      )}
      {results.length > 0 ? (
        <>
          <ResultsCount value={countLine(resultCount, totalCount)} />
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="font-bold">{countLine(resultCount, totalCount)}</p>
            <p className="flex flex-wrap gap-x-3 text-sm text-muted">
              {oldest && newest && (
                <span>
                  Jobs checked <CheckRange oldest={oldest} newest={newest} />
                </span>
              )}
              <CoverageLine
                as="span"
                employerCount={employerCount}
                checkedAt={oldestCheckAt}
              />
            </p>
          </div>
          <SortResultsForm criteria={criteria} view={view} />
          <RowList
            ordered
            label="Ranked jobs"
            className="border-y border-divider"
          >
            {results.map((job, index) => (
              <ResultRow
                key={job.jobId}
                job={job}
                index={index}
                criteria={criteria}
                applicationStates={applicationStates}
              />
            ))}
          </RowList>
          <ResultsFocus page={view.page} />
          {hasMore && (
            <Button asChild variant="secondary" className="justify-self-start">
              <Link
                href={resultsHref(criteria, { ...view, page: view.page + 1 })}
                prefetch={false}
                scroll={false}
              >
                Show more results
              </Link>
            </Button>
          )}
          {capped && (
            <p className="text-muted">
              Showing the first {resultCount} matches. Refine your search to see
              others.
            </p>
          )}
        </>
      ) : (
        <>
          <ResultsCount value="No roles meet all your criteria yet." />
          <EmptyState
            title="No roles meet all your criteria yet."
            actions={<EditSearchLink criteria={criteria} primary />}
          >
            {employerCount > 0 && (
              <p className="text-muted">
                BuzzScout searches{" "}
                <CoverageLink employerCount={employerCount} />.
              </p>
            )}
            <p className="text-muted">Try widening one thing at a time:</p>
            <BulletList items={WIDENING_TIPS} className="my-1.5 text-left" />
          </EmptyState>
        </>
      )}
    </div>
  );
}
