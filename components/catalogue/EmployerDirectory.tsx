import Link from "next/link";
import { connection } from "next/server";
import { loadEmployerDirectory } from "@/app/actions/coverage";
import { JobTime } from "@/app/jobs/job-presentation";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { SectionRow } from "@/components/ui/section-row";
import { StateBlock } from "@/components/ui/state-block";
import {
  browseEmployers,
  directoryOptions,
  type DirectoryEmployer,
  type DirectoryPage,
  type DirectoryQuery,
  type DirectoryRow,
} from "@/lib/domain/employer-browse";
import {
  directoryHref,
  employerHref,
} from "@/lib/search/employer-directory-query";
import { EmployerFilters, clearFiltersHref } from "./EmployerFilters";
import { EmployerPagination } from "./EmployerPagination";
import { EmployerSorts } from "./EmployerSorts";
import { Badge } from "@/components/ui/badge";
import {
  payLabel,
  profileLabel,
  rolesLabel,
  skillsLabel,
  sponsorLabel,
  workModeLabel,
} from "./employer-row-facts";
import { logCoverageFailure } from "./log-coverage-failure";

const SEARCH_PATH = "/search";

function EmployerName({ employerId, name }: DirectoryRow) {
  return (
    <Link
      href={employerHref(employerId)}
      className="underline underline-offset-4"
    >
      {name}
    </Link>
  );
}

function EmployerRow({
  employer,
  filtered,
}: {
  employer: DirectoryRow;
  filtered: boolean;
}) {
  const facts = [
    workModeLabel(employer),
    payLabel(employer),
    skillsLabel(employer),
  ];
  const sponsor = sponsorLabel(employer);
  return (
    <li>
      <SectionRow heading={<EmployerName {...employer} />}>
        <p className="text-muted">{profileLabel(employer)}</p>
        {sponsor ? (
          <p>
            <Badge tone="sage">{sponsor}</Badge>
          </p>
        ) : null}
        <p className="font-semibold">{rolesLabel(employer, filtered)}</p>
        {facts.map((fact) =>
          fact ? (
            <p key={fact} className="text-muted">
              {fact}
            </p>
          ) : null,
        )}
        <p className="text-muted">
          {employer.lastCheckedAt ? (
            <>
              Checked <JobTime value={employer.lastCheckedAt} />
            </>
          ) : (
            "Not checked yet"
          )}
        </p>
      </SectionRow>
    </li>
  );
}

function statusText(result: DirectoryPage): string {
  if (result.filtered) {
    return `${result.matchCount} of ${result.employerCount} employers match`;
  }
  const noun = result.employerCount === 1 ? "employer" : "employers";
  return `${result.employerCount} ${noun}`;
}

function DirectoryStatus({ result }: { result: DirectoryPage }) {
  return (
    <p
      role="status"
      className="border-b border-divider px-4.5 py-4 font-semibold sm:px-7"
    >
      {statusText(result)}
    </p>
  );
}

function EmployerResults({
  query,
  result,
}: {
  query: DirectoryQuery;
  result: DirectoryPage;
}) {
  if (result.matchCount === 0) {
    return (
      <PageCard padded={false} className="mt-6">
        <DirectoryStatus result={result} />
        <StateBlock
          title="No employers match these filters"
          actions={
            <Button asChild>
              <Link href={clearFiltersHref(query)}>Clear filters</Link>
            </Button>
          }
        >
          Try fewer filters, or a nearby town.
        </StateBlock>
      </PageCard>
    );
  }

  return (
    <>
      <PageCard padded={false} className="mt-6">
        <DirectoryStatus result={result} />
        <ul
          role="list"
          aria-label="Employers"
          className="px-4.5 sm:px-7 [&>li:first-child>section]:border-t-0"
        >
          {result.rows.map((employer) => (
            <EmployerRow
              key={employer.employerId}
              employer={employer}
              filtered={result.rolesFiltered}
            />
          ))}
        </ul>
      </PageCard>
      <EmployerPagination
        label="Employer pages"
        page={result.page}
        pageCount={result.pageCount}
        hrefFor={(page) => directoryHref({ ...query, page })}
      />
    </>
  );
}

async function readDirectory(): Promise<DirectoryEmployer[] | null> {
  try {
    return await loadEmployerDirectory();
  } catch (error) {
    logCoverageFailure(error);
    return null;
  }
}

export default async function EmployerDirectory({
  query,
}: {
  query: DirectoryQuery;
}) {
  await connection();
  const employers = await readDirectory();

  if (!employers) {
    return (
      <PageCard padded={false}>
        <StateBlock
          mood="worried"
          role="alert"
          title="We couldn't load the employer list"
          actions={
            <Button asChild>
              <Link href={directoryHref(query)}>Try again</Link>
            </Button>
          }
        >
          Something went wrong on our side. Try again in a moment.
        </StateBlock>
      </PageCard>
    );
  }

  if (employers.length === 0) {
    return (
      <PageCard padded={false}>
        <StateBlock
          title="No employers are being searched right now"
          actions={
            <Button asChild>
              <Link href={SEARCH_PATH}>Search jobs</Link>
            </Button>
          }
        >
          We&apos;re adding employers to the catalogue. Check back soon.
        </StateBlock>
      </PageCard>
    );
  }

  const result = browseEmployers(employers, query);
  const { locations, skills, hasSponsors } = directoryOptions(employers);

  return (
    <>
      <PageCard className="grid gap-4">
        <EmployerFilters
          query={query}
          locations={locations}
          skills={skills}
          hasSponsors={hasSponsors}
        />
        <EmployerSorts query={query} />
      </PageCard>
      <EmployerResults query={query} result={result} />
    </>
  );
}
