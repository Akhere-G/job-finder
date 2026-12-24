import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode, Ref } from "react";
import { ApplyLink } from "@/app/jobs/job-presentation";
import { JobFacts } from "@/components/jobs/JobFacts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

type SavedJobRowProps = {
  jobId: string;
  title: string;
  employerName: string;
  closed?: boolean;
  facts?: { location: string; salary: string };
  applyUrl?: string | null;
  provenance?: ReactNode;
  statusControl?: ReactNode;
  removeRef?: Ref<HTMLButtonElement>;
  onRemove: () => void;
};

export function SavedJobRow({
  jobId,
  title,
  employerName,
  closed = false,
  facts,
  applyUrl,
  provenance,
  statusControl,
  removeRef,
  onRemove,
}: SavedJobRowProps) {
  const href = `/jobs/${jobId}`;

  return (
    <li className="grid gap-2.5 border-t border-divider px-4 py-4.5 last:border-b sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-row-title leading-tight font-extrabold tracking-[-0.015em] [overflow-wrap:anywhere]">
            <Link
              href={href}
              prefetch={false}
              className="no-underline hover:underline"
            >
              {title}
            </Link>
          </h3>
          {closed && <Badge tone="red">Role closed</Badge>}
        </div>
        <p className="font-semibold">{employerName}</p>
        {facts && <JobFacts {...facts} />}
        {provenance && <p className="text-sm text-muted">{provenance}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {!closed && (
          <Link
            href={href}
            prefetch={false}
            className="inline-flex min-h-11 items-center gap-1.5 font-bold"
          >
            View job<span className="sr-only">: {title}</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
        {statusControl}
        <Button
          ref={removeRef}
          type="button"
          variant="ghost"
          aria-label={`Remove ${title} at ${employerName}`}
          onClick={onRemove}
        >
          Remove
        </Button>
        {applyUrl && (
          <ApplyLink
            href={applyUrl}
            title={title}
            employerName={employerName}
          />
        )}
      </div>
    </li>
  );
}

export function SavedJobsHeading({
  heading,
  description,
}: {
  heading: string;
  description: string;
}) {
  return (
    <>
      <h2
        id="saved-jobs-heading"
        className="text-section leading-tight font-extrabold tracking-[-0.02em]"
      >
        {heading}
      </h2>
      <p className="mt-1 mb-3.5 text-muted">{description}</p>
    </>
  );
}

export function savedJobsCount(count: number) {
  if (count === 0) return "Nothing saved";
  return `${count} saved ${count === 1 ? "job" : "jobs"}`;
}

export const CLOSED_ROLES_NOTE =
  "Removed from the employer’s site. Kept so you have a record.";

export function SavedJobsEmpty() {
  return (
    <EmptyState
      title="No saved jobs yet."
      actions={
        <Button asChild>
          <Link href="/search">Search jobs</Link>
        </Button>
      }
    >
      <p className="text-muted">Save a role to come back to it later.</p>
    </EmptyState>
  );
}
