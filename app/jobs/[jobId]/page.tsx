import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { loadJobDetailAction } from "@/app/actions/job-detail";
import { SaveToggle } from "@/app/saved/save-toggle";
import { ApplicationStatusSelect } from "@/components/applications/ApplicationStatusSelect";
import {
  ApplyLink,
  BackToResults,
  JobTime,
  providerNames,
  salaryLabel,
  workModeLabels,
} from "../job-presentation";
import { parseSearchValues, readSearchValues } from "@/lib/search/search-query";

export const metadata: Metadata = {
  title: "Job details",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function JobDetail({
  params,
}: Pick<PageProps<"/jobs/[jobId]">, "params">) {
  const { jobId } = await params;
  const job = await loadJobDetailAction(jobId);
  if (!job) notFound();
  const normalisedJobId = jobId.toLowerCase();
  const applicationStates = await loadApplicationStatesAction([
    normalisedJobId,
  ]);
  const application = applicationStates?.[normalisedJobId] ?? null;

  return (
    <article className="min-w-0 [overflow-wrap:anywhere]">
      <header className="grid justify-items-start gap-3 border-b border-divider pb-6 sm:pb-8">
        <h1 className="text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
          {job.title}
        </h1>
        <p className="text-xl font-semibold">{job.employerName}</p>
        <ul
          className="flex flex-wrap gap-x-5 gap-y-1 text-muted"
          role="list"
          aria-label="Job information"
        >
          <li>{job.location || "Location not stated"}</li>
          <li>{salaryLabel(job.salary)}</li>
          <li>{workModeLabels[job.workMode]}</li>
        </ul>
        {job.closed && (
          <div className="mt-2 rounded-lg border border-divider bg-surface p-4">
            <p className="font-semibold">Role closed</p>
            <p>This role has been removed from the employer&apos;s site.</p>
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <SaveToggle
            jobId={normalisedJobId}
            title={job.title}
            employerName={job.employerName}
            account={applicationStates ? { application } : undefined}
          />
          {applicationStates && (
            <ApplicationStatusSelect
              jobId={normalisedJobId}
              title={job.title}
              employerName={job.employerName}
              status={application?.status ?? "not_applied"}
            />
          )}
          {!job.closed &&
            (job.applyUrl ? (
              <ApplyLink
                href={job.applyUrl}
                title={job.title}
                employerName={job.employerName}
              />
            ) : (
              <p className="text-muted">Application link unavailable.</p>
            ))}
        </div>
      </header>

      <div className="grid items-start gap-8 pt-6 sm:pt-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="job-description">
          <h2 id="job-description" className="mb-3 text-2xl font-bold">
            Description
          </h2>
          {job.description?.trim() ? (
            <p className="leading-relaxed whitespace-pre-wrap">
              {job.description}
            </p>
          ) : (
            <p className="text-muted">Description not listed.</p>
          )}
        </section>

        <section
          aria-labelledby="job-source"
          className="min-w-0 rounded-xl border border-divider bg-surface p-4 sm:p-6"
        >
          <h2 id="job-source" className="text-xl font-bold">
            Source and freshness
          </h2>
          <dl className="mt-2 divide-y divide-divider">
            <div className="py-2">
              <dt className="text-sm text-muted">Source</dt>
              <dd>{providerNames[job.source]}</dd>
            </div>
            <div className="py-2">
              <dt className="text-sm text-muted">Posted</dt>
              <dd>
                {job.postedAt ? (
                  <JobTime value={job.postedAt} dateOnly />
                ) : (
                  "Not listed"
                )}
              </dd>
            </div>
            <div className="py-2">
              <dt className="text-sm text-muted">First seen</dt>
              <dd>
                <JobTime value={job.firstSeenAt} />
              </dd>
            </div>
            <div className="pt-2">
              <dt className="text-sm text-muted">Last checked</dt>
              <dd>
                <JobTime value={job.lastCheckedAt} />
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </article>
  );
}

async function BackToSearchResults({
  searchParams,
}: Pick<PageProps<"/jobs/[jobId]">, "searchParams">) {
  const criteria = parseSearchValues(readSearchValues(await searchParams));
  return <BackToResults criteria={criteria.success ? criteria.data : null} />;
}

export default function JobDetailPage({
  params,
  searchParams,
}: PageProps<"/jobs/[jobId]">) {
  return (
    <div className="site-content py-8 sm:py-12">
      <nav className="mb-3" aria-label="Job details">
        <Suspense fallback={<BackToResults criteria={null} />}>
          <BackToSearchResults searchParams={searchParams} />
        </Suspense>
      </nav>
      <Suspense
        fallback={
          <p role="status" className="text-muted">
            Loading job details…
          </p>
        }
      >
        <JobDetail params={params} />
      </Suspense>
    </div>
  );
}
