import Link from "next/link";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { searchJobsAction } from "@/app/actions/search";
import { SaveToggle } from "@/components/applications/SaveToggle";
import { ApplicationStatusBadge } from "@/components/applications/ApplicationStatusBadge";
import {
  CoverageLine,
  CoverageLink,
} from "@/components/catalogue/CoverageLine";
import { MatchBadgeList, VerdictBadge } from "@/components/jobs/MatchBadges";
import { JobRow } from "@/components/jobs/JobRow";
import { OfflineNotice } from "@/components/OfflineNotice";
import {
  RESULTS_HEADING_ID,
  ResultsFocus,
} from "@/components/search/ResultsFocus";
import {
  HiddenWhilePending,
  ResultsBody,
  ResultsNavigationProvider,
} from "@/components/search/ResultsNavigation";
import { ResultsPagination } from "@/components/search/ResultsPagination";
import { ResultsCount } from "@/components/search/ResultsStatus";
import { ResultsToggles } from "@/components/search/ResultsToggles";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { RowList } from "@/components/ui/row-list";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { StateBlock } from "@/components/ui/state-block";
import type { StoredProfileDetails } from "@/lib/accounts/read-profile-details";
import type { ApplicationSummary } from "@/lib/domain/application-transitions";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { SearchJob } from "@/lib/search/response";
import { type ResultView, resultsHref } from "@/lib/search/result-view";
import { searchHref } from "@/lib/search/search-query";
import { salaryLabel, workModeLabels } from "@/app/jobs/job-presentation";

const OFFLINE_MESSAGE =
  "You're offline. Reconnect to load results — your search is kept.";
const LOADING_ROWS = 5;
const NO_RESULTS = "No roles meet all your criteria yet.";
const CARD_INSET = "px-4.5 sm:px-7";

type ApplicationStates = Record<string, ApplicationSummary> | null;

function jobCount(count: number) {
  return `${count} ${count === 1 ? "job" : "jobs"}`;
}

function FitLine({ job }: { job: SearchJob }) {
  const reason = job.match?.reasons[0];
  if (!job.match) return job.fitSummary;
  if (!reason) return null;
  return (
    <>
      <span className="font-semibold">Why it suits you:</span> {reason}
    </>
  );
}

function ResultRow({
  job,
  criteria,
  applicationStates,
}: {
  job: SearchJob;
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
      applyUrl={job.applyUrl}
      verdict={
        job.match && job.match.verdict !== "might_not_be_a_fit" ? (
          <VerdictBadge verdict={job.match.verdict} />
        ) : null
      }
      badges={
        <>
          {job.match ? <MatchBadgeList badges={job.match.badges} /> : null}
          <ApplicationStatusBadge application={application} />
        </>
      }
      reason={<FitLine job={job} />}
      watchOut={job.match?.watchOut[0]}
      trailing={
        applicationStates ? (
          <SaveToggle
            jobId={job.jobId}
            title={job.title}
            employerName={job.company.name}
            application={application}
          />
        ) : null
      }
    />
  );
}

export function ResultsLoading() {
  return (
    <PageCard padded={false}>
      <SkeletonRows rows={LOADING_ROWS} trailing label="Loading results" />
    </PageCard>
  );
}

function ResultsError({
  criteria,
  view,
  offline,
}: {
  criteria: SearchCriteria;
  view: ResultView;
  offline: ReactNode;
}) {
  return (
    <PageCard className="grid gap-4">
      {offline}
      <ResultsCount value="We couldn't load results." />
      <StateBlock
        role="alert"
        mood="worried"
        title="We couldn't load results"
        actions={
          <Button asChild>
            <a href={resultsHref(criteria, view)}>Try again</a>
          </Button>
        }
      >
        Your search is still here. Try again in a moment.
      </StateBlock>
    </PageCard>
  );
}

function HiddenJobsNote({ children }: { children: ReactNode }) {
  return (
    <p className="text-sm text-muted">
      {children}{" "}
      <Link
        href="/profile"
        className="font-semibold text-foreground underline underline-offset-4"
      >
        Edit profile
      </Link>
    </p>
  );
}

function isOrAre(count: number): string {
  return count === 1 ? "is" : "are";
}

function TooFarNote({ count, miles }: { count: number; miles: number }) {
  return (
    <HiddenJobsNote>
      {jobCount(count)} further than {miles} miles {isOrAre(count)} hidden.
    </HiddenJobsNote>
  );
}

function AvoidedSectorNote({ count }: { count: number }) {
  return (
    <HiddenJobsNote>
      {jobCount(count)} in sectors you avoid {isOrAre(count)} hidden.
    </HiddenJobsNote>
  );
}

function EmptyResults({
  employerCount,
  hiddenAction,
}: {
  employerCount: number;
  hiddenAction: string | null;
}) {
  return (
    <div className={`${CARD_INSET} pb-4.5 sm:pb-7`}>
      <ResultsCount value={NO_RESULTS} />
      <StateBlock
        mood="searching"
        title={NO_RESULTS}
        actions={
          hiddenAction ? (
            <Button asChild variant="secondary">
              <Link href={hiddenAction} scroll={false}>
                Show roles that might not be a fit
              </Link>
            </Button>
          ) : null
        }
      >
        {employerCount > 0 ? (
          <>
            BuzzScout searches <CoverageLink employerCount={employerCount} />
            .{" "}
          </>
        ) : null}
        Try a related role, another work mode or a lower minimum pay.
      </StateBlock>
    </div>
  );
}

export default async function SearchResults({
  criteria,
  view,
  profile,
}: {
  criteria: SearchCriteria;
  view: ResultView;
  profile: StoredProfileDetails | null;
}) {
  await connection();
  const result = await searchJobsAction(criteria, view, profile);
  const offline = <OfflineNotice message={OFFLINE_MESSAGE} />;
  if (!result.ok) {
    return <ResultsError criteria={criteria} view={view} offline={offline} />;
  }

  const { results } = result.data;
  const {
    totalCount,
    page,
    pageCount,
    hiddenCount,
    tooFarCount,
    avoidedSectorCount,
    personalised,
    employerCount,
    oldestCheckAt,
    partialCoverage,
  } = result.meta;
  const shownView = { ...view, page };
  const applicationStates = await loadApplicationStatesAction(
    results.map((job) => job.jobId),
  );
  const maxDistanceMiles = profile?.profile.maxDistanceMiles ?? null;
  const hiddenAction =
    personalised && hiddenCount > 0 && !view.showAll
      ? resultsHref(criteria, { ...view, showAll: true, page: 1 })
      : null;

  return (
    <ResultsNavigationProvider>
      <section aria-labelledby={RESULTS_HEADING_ID} className="grid gap-4">
        <h2 id={RESULTS_HEADING_ID} tabIndex={-1} className="sr-only">
          Results
        </h2>
        <PageCard padded={false}>
          <div className={`grid gap-4 ${CARD_INSET} pt-4.5 pb-4 sm:pt-6`}>
            {offline}
            <ResultsToggles
              criteria={criteria}
              view={shownView}
              personalised={personalised}
            />
            {partialCoverage ? (
              <Banner>
                <p>
                  Some employers couldn&apos;t be checked just now, so a few
                  jobs may be out of date.
                </p>
              </Banner>
            ) : null}
            {tooFarCount > 0 && maxDistanceMiles !== null ? (
              <TooFarNote count={tooFarCount} miles={maxDistanceMiles} />
            ) : null}
            {avoidedSectorCount > 0 ? (
              <AvoidedSectorNote count={avoidedSectorCount} />
            ) : null}
          </div>
          <ResultsFocus page={page} />
          <ResultsBody>
            {results.length > 0 ? (
              <>
                <ResultsCount
                  value={`${jobCount(totalCount)}, page ${page} of ${pageCount}`}
                />
                <p
                  data-slot="results-status-line"
                  className={`border-b border-divider ${CARD_INSET} pb-3 text-sm text-muted`}
                >
                  <span className="font-bold text-foreground">
                    {jobCount(totalCount)}
                  </span>
                  {employerCount > 0 ? (
                    <>
                      {" · "}
                      <CoverageLine
                        as="span"
                        employerCount={employerCount}
                        checkedAt={oldestCheckAt}
                      />
                    </>
                  ) : null}
                </p>
                <RowList ordered label="Ranked jobs">
                  {results.map((job) => (
                    <ResultRow
                      key={job.jobId}
                      job={job}
                      criteria={criteria}
                      applicationStates={applicationStates}
                    />
                  ))}
                </RowList>
              </>
            ) : (
              <EmptyResults
                employerCount={employerCount}
                hiddenAction={hiddenAction}
              />
            )}
          </ResultsBody>
        </PageCard>
        {results.length > 0 ? (
          <HiddenWhilePending>
            <ResultsPagination
              criteria={criteria}
              view={shownView}
              page={page}
              pageCount={pageCount}
            />
          </HiddenWhilePending>
        ) : null}
      </section>
    </ResultsNavigationProvider>
  );
}
