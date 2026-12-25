import { Laptop, MapPin, Wallet } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { loadJobDetailForSearchAction } from "@/app/actions/job-detail";
import { SaveToggle } from "@/app/saved/save-toggle";
import { ApplicationStatusBadge } from "@/components/applications/ApplicationStatusBadge";
import { ApplicationStatusSelect } from "@/components/applications/ApplicationStatusSelect";
import { FitTable } from "@/components/jobs/FitTable";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList } from "@/components/ui/description-list";
import { SectionRow } from "@/components/ui/section-row";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { JobSearchContext } from "@/lib/search/job-detail-for-search";
import { searchHref } from "@/lib/search/search-query";
import {
  ApplyLink,
  BackToResults,
  JobTime,
  providerNames,
  salaryLabel,
  workModeLabels,
} from "../job-presentation";

const sectionHeading =
  "text-section leading-tight font-extrabold tracking-[-0.02em]";

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {icon}
      {children}
    </span>
  );
}

function HowItFits({ search }: { search: JobSearchContext }) {
  return (
    <section aria-labelledby="fit-heading" className="pb-3">
      <h2 id="fit-heading" className={sectionHeading}>
        How it fits your search
      </h2>
      <p className="mt-1 mb-3.5 text-muted">
        Compared with what you asked for. Seniority is what the posting implies.
      </p>
      <FitTable rows={search.rows} />
    </section>
  );
}

function StartASearch() {
  return (
    <Card className="mb-2">
      <h2 className="text-[1.1875rem] font-extrabold">
        See how this role fits you
      </h2>
      <p className="mt-1 mb-3 text-muted">
        Start a search to see how this role fits you.
      </p>
      <Button asChild>
        <Link href="/search">Start a search</Link>
      </Button>
    </Card>
  );
}

function MoreFromResults({
  search,
  criteria,
}: {
  search: JobSearchContext;
  criteria: SearchCriteria;
}) {
  if (search.moreFromResults.length === 0) return null;

  return (
    <section aria-labelledby="more-heading">
      <h2 id="more-heading" className="text-row-title font-extrabold">
        More from your results
      </h2>
      <ul role="list" className="mt-2">
        {search.moreFromResults.map((other) => (
          <li key={other.jobId} className="border-t border-divider py-2.5">
            <Link
              href={searchHref(`/jobs/${other.jobId}`, criteria)}
              prefetch={false}
              className="font-extrabold no-underline hover:underline"
            >
              {other.title}
            </Link>
            <p className="mt-0.5 text-sm text-muted">
              {other.company.name} · {other.location || "Location not stated"} ·{" "}
              {salaryLabel(other.salary)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function JobDetailView({
  jobId,
  criteria,
}: {
  jobId: string;
  criteria: SearchCriteria | null;
}) {
  const detail = await loadJobDetailForSearchAction(jobId, criteria);
  if (!detail) notFound();
  const { job, search } = detail;
  const normalisedJobId = jobId.toLowerCase();
  const applicationStates = await loadApplicationStatesAction([
    normalisedJobId,
  ]);
  const application = applicationStates?.[normalisedJobId] ?? null;
  const backLink =
    criteria && search ? (
      <BackToResults criteria={criteria} />
    ) : (
      <Link
        href="/search"
        className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      >
        Start a search
      </Link>
    );

  return (
    <article className="min-w-0 [overflow-wrap:anywhere]">
      <nav aria-label="Job details" className="mt-3">
        {backLink}
      </nav>
      <div className="relative mb-6 border-b border-divider pt-2 pb-4.5">
        {job.closed && (
          <Banner
            className="mb-4"
            actions={
              <Button asChild variant="secondary" size="sm">
                <Link
                  href={criteria ? searchHref("/search", criteria) : "/search"}
                >
                  Back to results
                </Link>
              </Button>
            }
          >
            <p>This role has been removed from the employer&apos;s site.</p>
          </Banner>
        )}
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-[-0.03em] sm:text-title">
            {job.title}
          </h1>
          <ApplicationStatusBadge application={application} />
        </div>
        <p className="mt-1 text-[1.1875rem] font-semibold">
          {job.employerName}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-3.5 gap-y-0.5">
          <Fact icon={<MapPin aria-hidden="true" className="size-4" />}>
            {job.location || "Location not stated"}
          </Fact>
          <Fact icon={<Laptop aria-hidden="true" className="size-4" />}>
            {workModeLabels[job.workMode]}
          </Fact>
          <Fact icon={<Wallet aria-hidden="true" className="size-4" />}>
            {salaryLabel(job.salary)}
          </Fact>
        </p>
        {search && <p className="mt-1.5 text-muted">{search.fitSummary}</p>}
        <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
          <SaveToggle
            jobId={normalisedJobId}
            title={job.title}
            employerName={job.employerName}
            account={applicationStates ? { application } : undefined}
          />
          {!job.closed && job.applyUrl && (
            <ApplyLink
              href={job.applyUrl}
              title={job.title}
              employerName={job.employerName}
            />
          )}
          {applicationStates && (
            <ApplicationStatusSelect
              jobId={normalisedJobId}
              title={job.title}
              employerName={job.employerName}
              status={application?.status ?? null}
            />
          )}
        </div>
        {!job.closed &&
          (job.applyUrl ? (
            <p className="mt-2 text-sm text-muted">
              Apply opens the employer&apos;s posting in a new tab. BuzzScout
              doesn&apos;t send applications.
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted">
              Application link unavailable.
            </p>
          ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
        <div className="min-w-0">
          {search ? <HowItFits search={search} /> : <StartASearch />}
          <SectionRow heading="Description">
            <div className="max-w-[68ch]">
              <p className="mb-2.5 text-sm text-muted">
                From {job.employerName}&apos;s posting, shown as text.
              </p>
              {job.closed ? (
                <p>The employer&apos;s description is no longer available.</p>
              ) : job.description?.trim() ? (
                <p className="leading-relaxed whitespace-pre-wrap">
                  {job.description}
                </p>
              ) : (
                <p className="text-muted">Description not listed.</p>
              )}
            </div>
          </SectionRow>
          <SectionRow heading="Source and freshness">
            <DescriptionList
              items={[
                {
                  term: "Source",
                  detail: `${providerNames[job.source]} board`,
                },
                {
                  term: "Posted",
                  detail: job.postedAt ? (
                    <JobTime value={job.postedAt} dateOnly />
                  ) : (
                    "Not listed"
                  ),
                },
                {
                  term: "First seen",
                  detail: <JobTime value={job.firstSeenAt} />,
                },
                {
                  term: "Last checked",
                  detail: <JobTime value={job.lastCheckedAt} />,
                },
                ...(job.closed
                  ? [
                      {
                        term: "Status",
                        detail: <Badge tone="red">Role closed</Badge>,
                      },
                    ]
                  : []),
              ]}
            />
          </SectionRow>
        </div>
        {search && criteria && (
          <aside className="content-start lg:border-l lg:border-divider lg:pl-8">
            <MoreFromResults search={search} criteria={criteria} />
          </aside>
        )}
      </div>
    </article>
  );
}
