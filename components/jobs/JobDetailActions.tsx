"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { SaveToggle } from "@/app/saved/save-toggle";
import { ApplicationStatusSelect } from "@/components/applications/ApplicationStatusSelect";
import { NOT_FOR_ME_LABEL } from "@/components/applications/application-labels";
import { saveApplicationChange } from "@/components/applications/application-requests";
import {
  ActionsMenu,
  type ActionsMenuItem,
} from "@/components/ui/actions-menu";
import { Button } from "@/components/ui/button";
import {
  isAppliedOrLater,
  type ApplicationStatus,
  type ApplicationSummary,
} from "@/lib/domain/application-transitions";

type JobDetailActionsProps = {
  jobId: string;
  title: string;
  employerName: string;
  applyUrl: string | null;
  account: { application: ApplicationSummary | null } | null;
};

function ApplyButton({
  href,
  title,
  employerName,
}: {
  href: string;
  title: string;
  employerName: string;
}) {
  return (
    <Button asChild>
      <a href={href} target="_blank" rel="noopener noreferrer">
        Apply on {employerName}
        <ExternalLink aria-hidden="true" />
        <span className="sr-only"> for {title} (opens in a new tab)</span>
      </a>
    </Button>
  );
}

function pageLink(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

export function JobDetailActions({
  jobId,
  title,
  employerName,
  applyUrl,
  account,
}: JobDetailActionsProps) {
  const [status, setStatus] = useState<ApplicationStatus | null>(
    account?.application?.status ?? null,
  );
  const [dismissed, setDismissed] = useState(
    account?.application?.reviewState === "dismissed",
  );
  const [message, setMessage] = useState("");
  const applied = isAppliedOrLater(status);

  async function markAsApplied() {
    if (await saveApplicationChange(jobId, { status: "applied" })) {
      setStatus("applied");
      setMessage(`${title} marked as applied.`);
      return;
    }
    setMessage(`Couldn’t mark ${title} as applied. Try again.`);
  }

  async function toggleNotForMe() {
    const next = dismissed ? "opened" : "dismissed";
    if (!(await saveApplicationChange(jobId, { reviewState: next }))) {
      setMessage(`Couldn’t update ${title}. Try again.`);
      return;
    }
    setDismissed(!dismissed);
    setMessage(
      dismissed
        ? `${title} is back in your jobs.`
        : `${title} is hidden. Find it under ${NOT_FOR_ME_LABEL} in Applications.`,
    );
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(pageLink());
      setMessage("Link copied.");
    } catch {
      setMessage("Couldn’t copy the link. Copy it from the address bar.");
    }
  }

  const notForMe = {
    kind: "button",
    label: dismissed ? "Show in my jobs again" : NOT_FOR_ME_LABEL,
    onSelect: toggleNotForMe,
  } satisfies ActionsMenuItem;
  const copy = {
    kind: "button",
    label: "Copy link",
    onSelect: copyLink,
  } satisfies ActionsMenuItem;
  const current: ApplicationSummary = {
    status,
    reviewState: dismissed ? "dismissed" : "opened",
  };

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2.5">
        {applyUrl && (
          <ApplyButton
            href={applyUrl}
            title={title}
            employerName={employerName}
          />
        )}
        {!applied && (
          <SaveToggle
            key={status ?? "untracked"}
            jobId={jobId}
            title={title}
            employerName={employerName}
            account={account ? { application: current } : undefined}
          />
        )}
        {account && !applied && (
          <Button type="button" variant="secondary" onClick={markAsApplied}>
            Mark as applied
          </Button>
        )}
        {account && applied && (
          <ApplicationStatusSelect
            jobId={jobId}
            title={title}
            employerName={employerName}
            status={status}
            onStatusChange={setStatus}
          />
        )}
        <ActionsMenu
          label={`More actions for ${title}`}
          items={account ? [notForMe, copy] : [copy]}
        />
      </div>
      <p role="status" className="mt-2 text-sm text-muted">
        {message}
      </p>
    </div>
  );
}
