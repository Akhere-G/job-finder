import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Job } from "@/db/job-schema";
import type { publishedSalaryRange } from "@/lib/ats/salary";
import type { ApiWorkMode } from "@/lib/domain/work-mode";
import type { SearchCriteria } from "@/lib/search/criteria";
import { searchHref } from "@/lib/search/search-query";

export const providerNames = {
  ashby: "Ashby",
  greenhouse: "Greenhouse",
  lever: "Lever",
} satisfies Record<Job["externalSource"], string>;

export const workModeLabels = {
  remote: "Remote",
  hybrid: "Hybrid",
  "in-office": "In-office",
  unspecified: "Work mode not listed",
} satisfies Record<ApiWorkMode, string>;

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/London",
  timeZoneName: "short",
});

export function JobTime({
  value,
  dateOnly = false,
}: {
  value: string;
  dateOnly?: boolean;
}) {
  const format = dateOnly ? dateFormat : dateTimeFormat;
  return <time dateTime={value}>{format.format(new Date(value))}</time>;
}

export function salaryLabel(salary: ReturnType<typeof publishedSalaryRange>) {
  if (!salary) return "Salary not listed";

  const format = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: salary.currency,
    maximumFractionDigits: 0,
  });
  const { min, max, period } = salary;
  const amount =
    min === max
      ? format.format(min)
      : `${format.format(min)}–${format.format(max)}`;
  return `${amount} per ${period}`;
}

export function ApplyLink({
  href,
  title,
  employerName,
}: {
  href: string;
  title: string;
  employerName: string;
}) {
  return (
    <Button asChild variant="secondary">
      <a href={href} target="_blank" rel="noopener noreferrer">
        Apply on the employer&apos;s site
        <ExternalLink aria-hidden="true" />
        <span className="sr-only">
          {" "}
          for {title} at {employerName} (opens in a new tab)
        </span>
      </a>
    </Button>
  );
}

export function BackToResults({
  criteria,
}: {
  criteria: SearchCriteria | null;
}) {
  return (
    <Link
      className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      href={criteria ? searchHref("/search", criteria) : "/search"}
    >
      {criteria ? (
        <>
          <span aria-hidden="true">←&nbsp;</span>Back to{" "}
          {criteria.roles[0].title} results
        </>
      ) : (
        "Back to results"
      )}
    </Link>
  );
}
