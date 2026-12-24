import { ArrowRight, ExternalLink, Laptop, MapPin, Wallet } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "cn";
import { ReasonChips } from "@/components/ui/reason-chips";

export type JobRowProps = {
  title: string;
  href: string;
  employerName: string;
  location: string;
  workMode: string;
  salary: string;
  fitSummary?: string;
  reasons?: string[];
  provenance: ReactNode;
  applyUrl: string | null;
  featured?: boolean;
  badge?: ReactNode;
  saveControl?: ReactNode;
};

const ROW_CLASS = "grid gap-2.5 border-t border-divider px-4 py-4.5";
const FEATURED_CLASS =
  "rounded-lg border border-l-[5px] border-primary-soft border-l-primary-border bg-primary-wash [&+li]:border-t-0";

export function JobRow({
  title,
  href,
  employerName,
  location,
  workMode,
  salary,
  fitSummary,
  reasons = [],
  provenance,
  applyUrl,
  featured = false,
  badge,
  saveControl,
}: JobRowProps) {
  return (
    <li className={cn(ROW_CLASS, featured && FEATURED_CLASS)}>
      <div className="min-w-0">
        {featured ? (
          <p className="mb-0.5 text-xs font-extrabold tracking-[0.04em] text-[#5c4510] uppercase">
            Best match
          </p>
        ) : null}
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h3 className="text-row-title font-extrabold tracking-[-0.015em] [overflow-wrap:anywhere]">
            <Link
              href={href}
              prefetch={false}
              className="no-underline hover:underline"
            >
              {title}
            </Link>
          </h3>
          {badge}
        </div>
        <p className="mt-0.5 font-semibold">{employerName}</p>
        <p className="mt-1 flex flex-wrap gap-x-3.5 gap-y-0.5 text-[0.9375rem]">
          <span className="inline-flex items-center gap-1.5">
            <MapPin aria-hidden="true" className="size-4 flex-none" />
            {location}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Laptop aria-hidden="true" className="size-4 flex-none" />
            {workMode}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Wallet aria-hidden="true" className="size-4 flex-none" />
            {salary}
          </span>
        </p>
        {fitSummary ? (
          <p className="mt-1.5 text-[0.9375rem]">{fitSummary}</p>
        ) : null}
        {reasons.length > 0 ? (
          <ReasonChips
            reasons={reasons}
            label="Why it fits"
            className="mt-1.5"
          />
        ) : null}
        <p className="mt-1.5 text-[0.8125rem] text-muted">{provenance}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Link
          href={href}
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-1.5 font-bold underline decoration-primary-border decoration-2 underline-offset-4"
        >
          View job
          <span className="sr-only">
            : {title} at {employerName}
          </span>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
        {saveControl}
        {applyUrl ? (
          <a
            href={applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4"
          >
            Apply on the employer&apos;s site
            <ExternalLink aria-hidden="true" className="size-3.5" />
            <span className="sr-only">
              {" "}
              for {title} at {employerName} (opens in a new tab)
            </span>
          </a>
        ) : null}
      </div>
    </li>
  );
}
