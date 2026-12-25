import Link from "next/link";
import type { ReactNode, Ref } from "react";
import { JobRow } from "@/components/jobs/JobRow";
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
  applyUrl = null,
  provenance,
  statusControl,
  removeRef,
  onRemove,
}: SavedJobRowProps) {
  return (
    <li className="border-t border-divider last:border-b">
      <JobRow
        title={title}
        href={`/jobs/${jobId}`}
        employerName={employerName}
        facts={facts ? [facts.location, facts.salary] : []}
        applyUrl={applyUrl}
        badges={closed ? <Badge tone="red">Role closed</Badge> : null}
        trailing={
          <>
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
          </>
        }
      >
        {provenance ? (
          <p className="text-[0.8125rem] text-muted">{provenance}</p>
        ) : null}
      </JobRow>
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
