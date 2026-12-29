"use client";

import Link from "next/link";
import { useState } from "react";
import { loadMatchDayAction } from "@/app/actions/daily-jobs";
import { salaryLabel, workModeLabels } from "@/app/jobs/job-presentation";
import { SaveToggle } from "@/components/applications/SaveToggle";
import { ApplicationStatusBadge } from "@/components/applications/ApplicationStatusBadge";
import { saveApplicationChange } from "@/components/applications/application-requests";
import { NOT_FOR_ME_LABEL } from "@/components/applications/application-labels";
import { JobRow } from "@/components/jobs/JobRow";
import {
  badgesBesideVerdict,
  MatchBadgeList,
  VerdictBadge,
} from "@/components/jobs/MatchBadges";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { RowList } from "@/components/ui/row-list";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { StateBlock } from "@/components/ui/state-block";
import { UndoToast } from "@/components/ui/toast";
import { isAppliedOrLater } from "@/lib/domain/application-transitions";
import { matchDayCountLabel, matchDayHeading } from "@/lib/domain/match-days";
import type { DailyJob, MatchDay } from "@/lib/jobs/daily-jobs";

const MAX_LOADING_ROWS = 3;

type DailyJobsProps = {
  today: string;
  days: MatchDay[];
  todaysJobs: DailyJob[];
  profileSummary: string;
};

type HiddenJob = Pick<DailyJob, "jobId" | "title">;

type Toast = { message: string; undo?: HiddenJob };

type DayLoad =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "failed" }
  | { state: "loaded"; jobs: DailyJob[] };

function DailyJobRow({
  job,
  onDismiss,
}: {
  job: DailyJob;
  onDismiss: (job: DailyJob) => void;
}) {
  const badges = badgesBesideVerdict(job.verdict, job.badges);
  const applied = isAppliedOrLater(job.application?.status ?? null);

  return (
    <JobRow
      title={job.title}
      href={`/jobs/${job.jobId}`}
      employerName={job.employerName}
      facts={[
        job.location || "Location not stated",
        workModeLabels[job.workMode],
        salaryLabel(job.salary),
      ]}
      applyUrl={job.applyUrl}
      verdict={<VerdictBadge verdict={job.verdict} />}
      badges={
        badges.length > 0 ? <MatchBadgeList badges={badges} /> : undefined
      }
      reason={job.reason}
      watchOut={job.watchOut}
      trailing={
        applied ? (
          <ApplicationStatusBadge application={job.application} />
        ) : (
          <SaveToggle
            jobId={job.jobId}
            title={job.title}
            employerName={job.employerName}
            application={job.application}
          />
        )
      }
      menuItems={[
        {
          kind: "button",
          label: NOT_FOR_ME_LABEL,
          onSelect: () => onDismiss(job),
        },
      ]}
    />
  );
}

function NoMatchesToday() {
  return (
    <StateBlock
      mood="rest"
      headingLevel={3}
      title="No matches today"
      actions={
        <Button asChild>
          <Link href="/search">Search jobs</Link>
        </Button>
      }
    >
      Nothing new suited your profile today. We’ll look again tomorrow morning.
    </StateBlock>
  );
}

function DayBody({
  load,
  hidden,
  isToday,
  expected,
  onRetry,
  onDismiss,
}: {
  load: DayLoad;
  hidden: ReadonlySet<string>;
  isToday: boolean;
  expected: number;
  onRetry: () => void;
  onDismiss: (job: DailyJob) => void;
}) {
  if (load.state === "idle" || load.state === "loading") {
    return (
      <SkeletonRows
        rows={Math.min(Math.max(expected, 1), MAX_LOADING_ROWS)}
        trailing
        label="Loading these jobs"
      />
    );
  }
  if (load.state === "failed") {
    return (
      <div
        role="alert"
        className="grid justify-items-start gap-3 px-4 py-5 sm:px-5"
      >
        <p>We couldn’t load these jobs.</p>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }
  const visible = load.jobs.filter((job) => !hidden.has(job.jobId));
  if (visible.length === 0 && isToday) return <NoMatchesToday />;
  if (visible.length === 0) {
    return (
      <p className="px-4 py-5 text-muted sm:px-5">
        No jobs left from this day.
      </p>
    );
  }
  return (
    <RowList>
      {visible.map((job) => (
        <DailyJobRow key={job.jobId} job={job} onDismiss={onDismiss} />
      ))}
    </RowList>
  );
}

function MatchDayAccordion({
  day,
  today,
  initialJobs,
  hidden,
  onDismiss,
}: {
  day: MatchDay;
  today: string;
  initialJobs: DailyJob[] | null;
  hidden: ReadonlySet<string>;
  onDismiss: (job: DailyJob) => void;
}) {
  const isToday = day.matchedOn === today;
  const [load, setLoad] = useState<DayLoad>(
    initialJobs ? { state: "loaded", jobs: initialJobs } : { state: "idle" },
  );
  const heading = matchDayHeading(day.matchedOn, today);
  const count =
    load.state === "loaded"
      ? load.jobs.filter((job) => !hidden.has(job.jobId)).length
      : day.count;

  async function loadJobs() {
    setLoad({ state: "loading" });
    const jobs = await loadMatchDayAction(day.matchedOn);
    setLoad(jobs ? { state: "loaded", jobs } : { state: "failed" });
  }

  function openChanged(open: boolean) {
    if (open && load.state === "idle") void loadJobs();
  }

  return (
    <Accordion
      title={heading.title}
      meta={heading.date ?? undefined}
      count={matchDayCountLabel(count, isToday)}
      countTone={isToday ? "new" : "default"}
      defaultOpen={isToday}
      onOpenChange={openChanged}
    >
      <h2 className="sr-only">
        {heading.date ? `${heading.title}, ${heading.date}` : heading.title}
      </h2>
      <DayBody
        load={load}
        hidden={hidden}
        isToday={isToday}
        expected={day.count}
        onRetry={() => void loadJobs()}
        onDismiss={onDismiss}
      />
    </Accordion>
  );
}

function withToday(days: MatchDay[], today: string): MatchDay[] {
  if (days.some((day) => day.matchedOn === today)) return days;
  return [{ matchedOn: today, count: 0 }, ...days];
}

export function DailyJobs({
  today,
  days,
  todaysJobs,
  profileSummary,
}: DailyJobsProps) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [toast, setToast] = useState<Toast | null>(null);

  function setHiddenJob(jobId: string, isHidden: boolean) {
    setHidden((current) => {
      const next = new Set(current);
      if (isHidden) next.add(jobId);
      else next.delete(jobId);
      return next;
    });
  }

  async function dismiss(job: DailyJob) {
    setHiddenJob(job.jobId, true);
    const saved = await saveApplicationChange(job.jobId, {
      reviewState: "dismissed",
    });
    if (!saved) {
      setHiddenJob(job.jobId, false);
      setToast({ message: `Couldn’t hide ${job.title}. Try again.` });
      return;
    }
    setToast({
      message: `${job.title} hidden. Find it under ${NOT_FOR_ME_LABEL} in Applications.`,
      undo: { jobId: job.jobId, title: job.title },
    });
  }

  async function undoDismiss({ jobId, title }: HiddenJob) {
    const restored = await saveApplicationChange(jobId, {
      reviewState: "opened",
    });
    if (!restored) {
      setToast({ message: `Couldn’t show ${title} again. Try again.` });
      return;
    }
    setHiddenJob(jobId, false);
    setToast({ message: `${title} is back in your jobs.` });
  }

  const undoTarget = toast?.undo;
  const undo = undoTarget ? () => void undoDismiss(undoTarget) : undefined;

  return (
    <>
      <PageCard padded={false}>
        {withToday(days, today).map((day) => (
          <MatchDayAccordion
            key={day.matchedOn}
            day={day}
            today={today}
            initialJobs={day.matchedOn === today ? todaysJobs : null}
            hidden={hidden}
            onDismiss={(job) => void dismiss(job)}
          />
        ))}
        <p className="border-t border-divider px-4 py-4 text-sm text-muted sm:px-5">
          Matching on your profile: {profileSummary}.{" "}
          <Link href="/profile" className="font-semibold text-foreground">
            Edit profile
          </Link>
        </p>
      </PageCard>
      {toast ? <UndoToast message={toast.message} onUndo={undo} /> : null}
    </>
  );
}
