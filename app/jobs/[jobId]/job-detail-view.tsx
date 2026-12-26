import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { loadApplicationStatesAction } from "@/app/actions/application-states";
import { loadJobDetailAction } from "@/app/actions/job-detail";
import { loadJobFitDetailsAction } from "@/app/actions/job-fit";
import { ApplicationStatusBadge } from "@/components/applications/ApplicationStatusBadge";
import { FitTable } from "@/components/jobs/FitTable";
import { JobDetailActions } from "@/components/jobs/JobDetailActions";
import { Accordion } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { BulletList } from "@/components/ui/bullet-list";
import { NO_JOB_SECTIONS } from "@/lib/domain/job-sections";
import { Button } from "@/components/ui/button";
import { PageCard, PageCardSection } from "@/components/ui/page-card";
import { StateBlock } from "@/components/ui/state-block";
import {
  badgesBesideVerdict,
  VerdictBadge,
} from "@/components/jobs/MatchBadges";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { JobFit } from "@/lib/jobs/job-fit";
import {
  BackToResults,
  JobTime,
  providerNames,
  salaryLabel,
  workModeLabels,
} from "../job-presentation";

type JobDetail = NonNullable<Awaited<ReturnType<typeof loadJobDetailAction>>>;

function jobFacts(job: JobDetail): string[] {
  return [
    job.employerName,
    job.location || "Location not stated",
    workModeLabels[job.workMode],
    salaryLabel(job.salary),
  ];
}

function FitBadges({ fit }: { fit: JobFit }) {
  const badges = badgesBesideVerdict(fit.verdict, fit.badges);
  if (badges.length === 0) return null;
  return (
    <ul role="list" aria-label="Fit" className="mt-3 flex flex-wrap gap-2">
      {badges.map((badge) => (
        <li key={badge.label}>
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </li>
      ))}
    </ul>
  );
}

function JobHeader({
  job,
  fit,
  children,
}: {
  job: JobDetail;
  fit: JobFit | null;
  children?: ReactNode;
}) {
  return (
    <header>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-[-0.03em]">
            {job.title}
          </h1>
          <p className="mt-1 text-muted">
            {jobFacts(job).join(" · ")}
            {job.postedAt && (
              <>
                {" · Posted "}
                <JobTime value={job.postedAt} dateOnly />
              </>
            )}
          </p>
        </div>
        {fit && <VerdictBadge verdict={fit.verdict} className="text-sm" />}
      </div>
      {fit && <FitBadges fit={fit} />}
      {children}
    </header>
  );
}

function MissingSkillsPrompt({ missing }: { missing: string[] }) {
  if (missing.length === 0) return null;
  return (
    <p className="mt-3 text-sm text-muted">
      Missing {missing.join(", ")}? If you&apos;ve used{" "}
      {missing.length === 1 ? "it" : "them"},{" "}
      <Link href="/profile" className="underline underline-offset-4">
        add {missing.length === 1 ? "it" : "them"} to your Profile
      </Link>
      .
    </p>
  );
}

function HowItFits({ fit }: { fit: JobFit }) {
  return (
    <PageCardSection
      heading="How it fits you"
      lede="Compared with your Profile. Level is what the listing implies."
    >
      <FitTable rows={fit.rows} />
      <MissingSkillsPrompt missing={fit.required.missing} />
    </PageCardSection>
  );
}

function SetUpProfile() {
  return (
    <PageCardSection heading="How it fits you">
      <p className="mb-3 text-muted">
        Add your Profile to see how this role fits your level, pay, distance and
        skills.
      </p>
      <Button asChild variant="secondary">
        <Link href="/profile">Set up my profile</Link>
      </Button>
    </PageCardSection>
  );
}

function ListSection({ heading, items }: { heading: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <PageCardSection heading={heading}>
      <BulletList items={items} />
    </PageCardSection>
  );
}

function AskingFor({ requirements }: { requirements: string[] }) {
  return (
    <PageCardSection heading="Requirements">
      {requirements.length ? (
        <BulletList items={requirements} />
      ) : (
        <p className="text-muted">
          The listing doesn&apos;t list requirements.
        </p>
      )}
    </PageCardSection>
  );
}

function AboutListing({ job }: { job: JobDetail }) {
  return (
    <PageCardSection heading="About this listing">
      <p className="text-muted">
        From {job.employerName}&apos;s {providerNames[job.source]} board,
        checked <JobTime value={job.lastCheckedAt} />. First seen{" "}
        <JobTime value={job.firstSeenAt} />. Apply links go to the
        employer&apos;s own site; BuzzScout doesn&apos;t send applications.
      </p>
      {job.description?.trim() ? (
        <Accordion
          title="Full job description"
          className="mt-3 rounded-[0.8125rem] border border-divider"
        >
          <p className="max-w-[68ch] px-4 py-3 leading-relaxed whitespace-pre-wrap sm:px-5">
            {job.description}
          </p>
        </Accordion>
      ) : (
        <p className="mt-2 text-muted">Description not listed.</p>
      )}
    </PageCardSection>
  );
}

function ClosedRole({ job, signedIn }: { job: JobDetail; signedIn: boolean }) {
  return (
    <StateBlock
      title="This role has closed"
      actions={
        signedIn ? (
          <Button asChild variant="secondary">
            <Link href="/applications">Open Applications</Link>
          </Button>
        ) : undefined
      }
    >
      {job.employerName} took this listing down. If you saved or applied, it
      stays in Applications.
    </StateBlock>
  );
}

export default async function JobDetailView({
  jobId,
  criteria,
}: {
  jobId: string;
  criteria: SearchCriteria | null;
}) {
  const normalisedJobId = jobId.toLowerCase();
  const [job, fitDetails, applicationStates] = await Promise.all([
    loadJobDetailAction(jobId),
    loadJobFitDetailsAction(normalisedJobId),
    loadApplicationStatesAction([normalisedJobId]),
  ]);
  if (!job) notFound();
  const application = applicationStates?.[normalisedJobId] ?? null;
  const signedIn = applicationStates !== null;
  const fit = job.closed ? null : (fitDetails?.fit ?? null);
  const sections = fitDetails?.sections ?? NO_JOB_SECTIONS;

  return (
    <article className="min-w-0 [overflow-wrap:anywhere]">
      <nav aria-label="Job details" className="mt-3 mb-2">
        <BackToResults criteria={criteria} />
      </nav>
      <PageCard>
        <JobHeader job={job} fit={fit}>
          {job.closed ? (
            <p className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone="red">Role closed</Badge>
              <ApplicationStatusBadge application={application} />
            </p>
          ) : (
            <JobDetailActions
              jobId={normalisedJobId}
              title={job.title}
              employerName={job.employerName}
              applyUrl={job.applyUrl}
              account={signedIn ? { application } : null}
            />
          )}
        </JobHeader>
        <div className="mt-8">
          {job.closed ? (
            <ClosedRole job={job} signedIn={signedIn} />
          ) : (
            <>
              {fit && <HowItFits fit={fit} />}
              {signedIn && !fit && <SetUpProfile />}
              <ListSection
                heading="Responsibilities"
                items={sections.responsibilities}
              />
              <AskingFor requirements={fitDetails?.requirements ?? []} />
              <ListSection heading="Benefits" items={sections.benefits} />
              <ListSection
                heading="How to apply"
                items={sections.applicationProcess}
              />
              <ListSection heading="Values" items={sections.companyValues} />
              <AboutListing job={job} />
            </>
          )}
        </div>
      </PageCard>
    </article>
  );
}
