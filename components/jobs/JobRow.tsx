import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "cn";
import {
  ActionsMenu,
  type ActionsMenuItem,
} from "@/components/ui/actions-menu";

export type JobRowProps = {
  title: string;
  href: string;
  employerName: string;
  facts: string[];
  applyUrl: string | null;
  applyLabel?: string;
  verdict?: ReactNode;
  badges?: ReactNode;
  reason?: ReactNode;
  watchOut?: ReactNode;
  children?: ReactNode;
  trailing?: ReactNode;
  menuItems?: ActionsMenuItem[];
  featured?: boolean;
  headingId?: string;
  onOpen?: () => void;
};

const APPROVED_APPLY_PROTOCOL = "https:";

const ROW_CLASS =
  "grid min-w-0 gap-2.5 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-4 sm:px-5";
const FEATURED_CLASS = "rounded-lg border border-primary-soft bg-primary-wash";

function isApprovedApplyUrl(url: string | null): url is string {
  if (!url) return false;
  try {
    return new URL(url).protocol === APPROVED_APPLY_PROTOCOL;
  } catch {
    return false;
  }
}

function standardMenuItems({
  href,
  employerName,
  applyUrl,
  applyLabel = `Apply on ${employerName}`,
  onOpen,
}: Pick<
  JobRowProps,
  "href" | "employerName" | "applyUrl" | "applyLabel" | "onOpen"
>): ActionsMenuItem[] {
  const items: ActionsMenuItem[] = [
    { kind: "link", label: "View job", href, onSelect: onOpen },
  ];
  if (isApprovedApplyUrl(applyUrl)) {
    items.push({
      kind: "link",
      label: applyLabel,
      href: applyUrl,
      external: true,
    });
  }
  return items;
}

function FactsLine({
  employerName,
  facts,
}: {
  employerName: string;
  facts: string[];
}) {
  return (
    <p className="flex flex-wrap gap-x-1.5 text-sm text-muted">
      <span className="font-semibold text-foreground">{employerName}</span>
      {facts.map((fact) => (
        <span key={fact}>
          <span aria-hidden="true">· </span>
          {fact}
        </span>
      ))}
    </p>
  );
}

export function JobRow({
  title,
  href,
  employerName,
  facts,
  applyUrl,
  applyLabel,
  verdict,
  badges,
  reason,
  watchOut,
  children,
  trailing,
  menuItems = [],
  featured = false,
  headingId,
  onOpen,
}: JobRowProps) {
  const items = [
    ...standardMenuItems({
      href,
      employerName,
      applyUrl,
      applyLabel,
      onOpen,
    }),
    ...menuItems,
  ];

  return (
    <article
      data-slot="job-row"
      className={cn(ROW_CLASS, featured && FEATURED_CLASS)}
    >
      <div className="grid min-w-0 gap-1.5">
        {featured ? (
          <p className="text-xs font-extrabold tracking-[0.04em] text-[#5c4510] uppercase">
            Best match
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3
            id={headingId}
            tabIndex={headingId ? -1 : undefined}
            className="text-[1.0625rem] leading-snug font-bold [overflow-wrap:anywhere]"
          >
            <Link
              href={href}
              prefetch={false}
              onClick={onOpen}
              className="no-underline hover:underline"
            >
              {title}
            </Link>
          </h3>
          {verdict}
        </div>
        <FactsLine employerName={employerName} facts={facts} />
        {badges ? <div className="flex flex-wrap gap-1.5">{badges}</div> : null}
        {reason ? <p className="text-[0.90625rem]">{reason}</p> : null}
        {watchOut ? (
          <p className="text-[0.90625rem] text-error">
            <span className="font-semibold">Watch out:</span> {watchOut}
          </p>
        ) : null}
        {children}
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
        {trailing}
        <ActionsMenu
          label={`More actions for ${title} at ${employerName}`}
          items={items}
          className="ml-auto sm:ml-0"
        />
      </div>
    </article>
  );
}
