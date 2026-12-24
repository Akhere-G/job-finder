import Link from "next/link";
import { connection } from "next/server";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { searchJobsAction } from "@/app/actions/search";
import { SaveToggle } from "@/app/saved/save-toggle";
import {
  CoverageLine,
  CoverageLink,
} from "@/components/catalogue/CoverageLine";
import { ApplicationStatusSelect } from "@/components/applications/ApplicationStatusSelect";
import type { ApplicationSummary } from "@/lib/domain/application-transitions";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { SearchJob } from "@/lib/search/response";
import { searchHref } from "@/lib/search/search-query";
import {
  ApplyLink,
  JobTime,
  providerNames,
  salaryLabel,
  workModeLabels,
} from "./job-presentation";

const noticeClass = "rounded-lg border border-divider bg-surface p-4";

function CheckRange({ oldest, newest }: { oldest: string; newest: string }) {
  if (oldest === newest) return <JobTime value={oldest} />;

  return (
    <>
      between <JobTime value={oldest} /> and <JobTime value={newest} />
    </>
  );
}

type ApplicationStates = Record<string, ApplicationSummary> | null;

function JobCard({
  job,
  applicationStates,
}: {
  job: SearchJob;
  applicationStates: ApplicationStates;
}) {
  const application = applicationStates?.[job.jobId] ?? null;
  const { salary } = job;
  const salaryNotComparable =
    "Salary not comparable in your chosen currency and period";
  const alreadyShown = ["Salary not listed", "Work mode not listed"];
  if (!job.location) alreadyShown.push("Job location unknown");
  const missing = job.missingInformation
    .filter((message) => !alreadyShown.includes(message))
    .map((message) =>
      salary && message === salaryNotComparable
        ? `Salary in ${salary.currency}/${salary.period} — not compared`
        : message,
    );

  return (
    <li className="grid gap-2 rounded-xl border border-divider bg-surface p-4 sm:p-6">
      <h2 className="text-xl leading-tight font-bold sm:text-2xl">
        {job.title}
      </h2>
      <p className="font-semibold">{job.company.name}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <span>{job.location || "Location not stated"}</span>
        <span>{workModeLabels[job.workMode]}</span>
        <span>{salaryLabel(salary)}</span>
      </p>
      {job.collapsedCount > 0 && (
        <p className="text-sm text-muted">
          Also listed {job.collapsedCount} more{" "}
          {job.collapsedCount === 1 ? "time" : "times"} by this employer
        </p>
      )}
      <div className="rounded-lg bg-accent p-3">
        <h3 className="font-semibold">{job.fitSummary}</h3>
        {job.reasons.length > 0 && (
          <ul className="list-disc ps-5 text-sm">
            {job.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        )}
      </div>
      {missing.length > 0 && (
        <div>
          <h3 className="font-semibold">Missing information</h3>
          <ul className="list-disc ps-5 text-sm">
            {missing.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-1 grid justify-items-start gap-3 border-t border-divider pt-3">
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <span>{providerNames[job.source]}</span>
          <span>
            First seen <JobTime value={job.firstSeenAt} />
          </span>
          <span>
            Checked <JobTime value={job.lastCheckedAt} />
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            href={`/jobs/${job.jobId}`}
            prefetch={false}
          >
            View job
            <span className="sr-only">
              {" "}
              for {job.title} at {job.company.name}
            </span>
          </Link>
          <ApplyLink
            href={job.applyUrl}
            title={job.title}
            employerName={job.company.name}
          />
          <SaveToggle
            jobId={job.jobId}
            title={job.title}
            employerName={job.company.name}
            account={applicationStates ? { application } : undefined}
          />
          {applicationStates && (
            <ApplicationStatusSelect
              jobId={job.jobId}
              title={job.title}
              employerName={job.company.name}
              status={application?.status ?? "not_applied"}
            />
          )}
        </div>
      </div>
    </li>
  );
}

export function ResultsLoading() {
  return (
    <p className={noticeClass} role="status">
      Loading results…
    </p>
  );
}

export default async function JobResults({
  criteria,
}: {
  criteria: SearchCriteria;
}) {
  await connection();
  const result = await searchJobsAction(criteria);
  if (!result.ok) {
    return (
      <div className={noticeClass}>
        <p role="status">We couldn&apos;t load results. Try again.</p>
        <a
          className="inline-flex min-h-11 items-center underline underline-offset-4"
          href={searchHref("/jobs", criteria)}
        >
          Try again
        </a>
      </div>
    );
  }

  const { results } = result.data;
  const { resultCount, employerCount, oldestCheckAt, partialCoverage } =
    result.meta;
  const applicationStates = await loadApplicationStatesAction(
    results.map((job) => job.jobId),
  );
  const checks = results.map((job) => job.lastCheckedAt).sort();
  const oldest = checks[0];
  const newest = checks.at(-1);

  return (
    <>
      <div
        className="flex flex-wrap gap-x-5 gap-y-1 border-t border-divider pt-4 text-muted"
        role="status"
      >
        <strong className="text-foreground">
          {resultCount} {resultCount === 1 ? "result" : "results"}
        </strong>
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
      </div>
      {partialCoverage && (
        <p className={noticeClass} role="status">
          Some employers couldn&apos;t be checked just now.
          {oldest && newest && (
            <>
              {" Showing jobs last checked "}
              <CheckRange oldest={oldest} newest={newest} />.
            </>
          )}
        </p>
      )}
      {results.length > 0 ? (
        <ol className="grid gap-4" aria-label="Ranked jobs" role="list">
          {results.map((job) => (
            <JobCard
              key={job.jobId}
              job={job}
              applicationStates={applicationStates}
            />
          ))}
        </ol>
      ) : (
        <p className={noticeClass} role="status">
          No roles meet all your criteria yet.
          {employerCount > 0 && (
            <>
              {" BuzzScout searches "}
              <CoverageLink employerCount={employerCount} />.
            </>
          )}{" "}
          Try broadening a filter.
        </p>
      )}
    </>
  );
}
