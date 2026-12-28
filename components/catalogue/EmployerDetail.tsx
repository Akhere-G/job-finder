import Link from "next/link";
import { connection } from "next/server";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { loadDirectoryEmployer } from "@/app/actions/coverage";
import {
  JobTime,
  salaryLabel,
  workModeLabels,
} from "@/app/jobs/job-presentation";
import { ApplicationStatusBadge } from "@/components/applications/ApplicationStatusBadge";
import { SaveToggle } from "@/components/applications/SaveToggle";
import { JobRow } from "@/components/jobs/JobRow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { PageHero } from "@/components/ui/page-hero";
import { RowList } from "@/components/ui/row-list";
import { StateBlock } from "@/components/ui/state-block";
import { publishedSalaryRange } from "@/lib/ats/salary";
import {
  pageEmployerJobs,
  type DirectoryEmployer,
  type DirectoryJob,
} from "@/lib/domain/employer-browse";
import { toApiWorkMode } from "@/lib/domain/work-mode";
import {
  EMPLOYERS_PATH,
  employerHref,
} from "@/lib/search/employer-directory-query";
import { EmployerPagination } from "./EmployerPagination";
import {
  httpsWebsiteHref,
  profileLabel,
  sponsorLabel,
} from "./employer-row-facts";
import { logCoverageFailure } from "./log-coverage-failure";

const SEARCH_PATH = "/search";
const NO_LOCATION = "Location not stated";

type ApplicationStates = Awaited<
  ReturnType<typeof loadApplicationStatesAction>
>;

function roleCountLabel(count: number): string {
  return `${count} open UK ${count === 1 ? "role" : "roles"}`;
}

function EmployerFacts({ employer }: { employer: DirectoryEmployer }) {
  const website = httpsWebsiteHref(employer.websiteUrl);
  const sponsor = sponsorLabel(employer);
  return (
    <div className="grid gap-2 border-b border-divider px-4.5 py-4 text-sm sm:px-7">
      {sponsor ? (
        <p>
          <Badge tone="sage">{sponsor}</Badge>
        </p>
      ) : null}
      <p className="text-muted">
        {roleCountLabel(employer.jobs.length)}
        {employer.lastCheckedAt ? (
          <>
            {" · "}Checked <JobTime value={employer.lastCheckedAt} />
          </>
        ) : null}
      </p>
      <p className="flex flex-wrap gap-x-4">
        <Link
          href={EMPLOYERS_PATH}
          className="inline-flex min-h-11 items-center underline underline-offset-4"
        >
          <span aria-hidden="true">←&nbsp;</span>All employers
        </Link>
        {website ? (
          <a
            href={website}
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Website<span className="sr-only">, {employer.name}</span>
          </a>
        ) : null}
      </p>
    </div>
  );
}

function RoleRow({
  job,
  employerName,
  applicationStates,
}: {
  job: DirectoryJob;
  employerName: string;
  applicationStates: ApplicationStates;
}) {
  const application = applicationStates?.[job.jobId] ?? null;
  return (
    <JobRow
      title={job.title}
      href={`/jobs/${job.jobId}`}
      employerName={employerName}
      facts={[
        job.locationText || NO_LOCATION,
        workModeLabels[toApiWorkMode(job.workMode)],
        salaryLabel(publishedSalaryRange(job)),
      ]}
      applyUrl={job.applyUrl}
      badges={<ApplicationStatusBadge application={application} />}
      trailing={
        applicationStates ? (
          <SaveToggle
            jobId={job.jobId}
            title={job.title}
            employerName={employerName}
            application={application}
          />
        ) : null
      }
    />
  );
}

type ShownRoles = ReturnType<typeof pageEmployerJobs>;

function EmployerRoles({
  employer,
  shown,
  applicationStates,
}: {
  employer: DirectoryEmployer;
  shown: ShownRoles;
  applicationStates: ApplicationStates;
}) {
  if (employer.jobs.length === 0) {
    return (
      <PageCard padded={false}>
        <EmployerFacts employer={employer} />
        <StateBlock
          title="No open UK roles right now"
          headingLevel={2}
          actions={
            <Button asChild>
              <Link href={SEARCH_PATH}>Search jobs</Link>
            </Button>
          }
        >
          We check {employer.name}&apos;s job board every day. Search other
          employers in the meantime.
        </StateBlock>
      </PageCard>
    );
  }

  return (
    <>
      <PageCard padded={false}>
        <EmployerFacts employer={employer} />
        <RowList label={`Open roles at ${employer.name}`}>
          {shown.jobs.map((job) => (
            <RoleRow
              key={job.jobId}
              job={job}
              employerName={employer.name}
              applicationStates={applicationStates}
            />
          ))}
        </RowList>
      </PageCard>
      <EmployerPagination
        label="Role pages"
        page={shown.page}
        pageCount={shown.pageCount}
        hrefFor={(target) => employerHref(employer.employerId, target)}
      />
    </>
  );
}

async function readEmployer(
  employerId: string,
): Promise<DirectoryEmployer | null | "unavailable"> {
  try {
    return await loadDirectoryEmployer(employerId);
  } catch (error) {
    logCoverageFailure(error);
    return "unavailable";
  }
}

export default async function EmployerDetail({
  employerId,
  page,
}: {
  employerId: string;
  page: number;
}) {
  await connection();
  const employer = await readEmployer(employerId);

  if (employer === "unavailable") {
    return (
      <PageCard padded={false} className="mt-6">
        <StateBlock
          mood="worried"
          role="alert"
          headingLevel={1}
          title="We couldn't load this employer"
          actions={
            <Button asChild>
              <Link href={employerHref(employerId, page)}>Try again</Link>
            </Button>
          }
        >
          Something went wrong on our side. Try again in a moment.
        </StateBlock>
      </PageCard>
    );
  }

  if (!employer) {
    return (
      <PageCard padded={false} className="mt-6">
        <StateBlock
          headingLevel={1}
          title="We couldn't find that employer"
          actions={
            <Button asChild>
              <Link href={EMPLOYERS_PATH}>See all employers</Link>
            </Button>
          }
        >
          It may have left the catalogue, or the link is wrong.
        </StateBlock>
      </PageCard>
    );
  }

  const shown = pageEmployerJobs(employer.jobs, page);
  const applicationStates =
    shown.jobs.length > 0
      ? await loadApplicationStatesAction(shown.jobs.map((job) => job.jobId))
      : null;
  return (
    <>
      <PageHero title={employer.name} lede={profileLabel(employer)} />
      <EmployerRoles
        employer={employer}
        shown={shown}
        applicationStates={applicationStates}
      />
    </>
  );
}
