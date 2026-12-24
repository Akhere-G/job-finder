import Link from "next/link";
import { connection } from "next/server";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { searchJobsAction } from "@/app/actions/search";
import { SaveToggle } from "@/app/saved/save-toggle";
import { ApplicationStatusBadge } from "@/components/applications/ApplicationStatusBadge";
import { JobRow } from "@/components/jobs/JobRow";
import { OfflineNotice } from "@/components/OfflineNotice";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { ApplicationSummary } from "@/lib/domain/application-transitions";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { SearchJob } from "@/lib/search/response";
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
  featured,
  criteria,
  applicationStates,
}: {
  job: SearchJob;
  featured: boolean;
  criteria: SearchCriteria;
  applicationStates: ApplicationStates;
}) {
  const application = applicationStates?.[job.jobId] ?? null;

  return (
    <JobRow
      title={job.title}
      href={searchHref(`/jobs/${job.jobId}`, criteria)}
      employerName={job.company.name}
      location={job.location || "Location not stated"}
      workMode={workModeLabels[job.workMode]}
      salary={salaryLabel(job.salary)}
      fitSummary={job.fitSummary}
      reasons={job.reasons}
      provenance={<Provenance job={job} />}
      applyUrl={job.applyUrl}
      featured={featured}
      badge={<ApplicationStatusBadge application={application} />}
      saveControl={
        <SaveToggle
          jobId={job.jobId}
          title={job.title}
          employerName={job.company.name}
          account={applicationStates ? { application } : undefined}
        />
      }
    />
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
}: {
  criteria: SearchCriteria;
}) {
  await connection();
  const result = await searchJobsAction(criteria);
  const offline = <OfflineNotice message={OFFLINE_MESSAGE} />;
  if (!result.ok) {
    return (
      <div className="grid gap-4">
        {offline}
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
  const { resultCount, partialCoverage } = result.meta;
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
          <div
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
            role="status"
          >
            <p className="font-bold">
              {resultCount} {resultCount === 1 ? "match" : "matches"}
            </p>
            {oldest && newest && (
              <p className="text-sm text-muted">
                Jobs checked <CheckRange oldest={oldest} newest={newest} />
              </p>
            )}
          </div>
          <ol
            role="list"
            aria-label="Ranked jobs"
            className="grid [&>li:last-child]:border-b"
          >
            {results.map((job, index) => (
              <ResultRow
                key={job.jobId}
                job={job}
                featured={index === 0}
                criteria={criteria}
                applicationStates={applicationStates}
              />
            ))}
          </ol>
        </>
      ) : (
        <EmptyState
          title="No roles meet all your criteria yet."
          actions={<EditSearchLink criteria={criteria} primary />}
        >
          <p className="text-muted">Try widening one thing at a time:</p>
          <ul role="list" className="my-1.5 grid gap-1.5 text-left">
            {WIDENING_TIPS.map((tip) => (
              <li
                key={tip}
                className="relative pl-5.5 before:absolute before:top-[0.55em] before:left-0.5 before:size-2.25 before:rotate-45 before:rounded-[2px] before:bg-primary-border"
              >
                {tip}
              </li>
            ))}
          </ul>
        </EmptyState>
      )}
    </div>
  );
}
