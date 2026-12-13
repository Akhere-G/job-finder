import { connection } from "next/server";
import { searchJobsAction } from "@/app/actions/search";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { SearchJob } from "@/lib/search/response";
import { searchHref } from "@/lib/search/search-query";

const providerNames = {
  ashby: "Ashby",
  greenhouse: "Greenhouse",
  lever: "Lever",
} satisfies Record<SearchJob["source"], string>;

const workModeLabels = {
  remote: "Remote",
  hybrid: "Hybrid",
  "in-office": "In-office",
  unspecified: "Work mode not listed",
} satisfies Record<SearchJob["workMode"], string>;

const noticeClass = "rounded-lg border border-divider bg-surface p-4";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/London",
  timeZoneName: "short",
});

function CheckTime({ value }: { value: string }) {
  return <time dateTime={value}>{dateFormat.format(new Date(value))}</time>;
}

function CheckRange({ oldest, newest }: { oldest: string; newest: string }) {
  if (oldest === newest) return <CheckTime value={oldest} />;

  return (
    <>
      between <CheckTime value={oldest} /> and <CheckTime value={newest} />
    </>
  );
}

function salaryLabel(salary: SearchJob["salary"]) {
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

function JobCard({ job }: { job: SearchJob }) {
  const { salary } = job;
  const salaryNotComparable =
    "Salary not comparable in your chosen currency and period";
  const alreadyShown = ["Salary not listed", "Work mode not listed"];
  if (!job.location) alreadyShown.push("Job location unknown");
  const missing = job.missingInformation
    .filter((message) => !alreadyShown.includes(message))
    .map((message) =>
      salary && message === salaryNotComparable
        ? `Salary in ${salary.currency}/${salary.period} — not compared`
        : message,
    );

  return (
    <li className="grid gap-2 rounded-xl border border-divider bg-surface p-4 sm:p-6">
      <h2 className="text-xl leading-tight font-bold sm:text-2xl">
        {job.title}
      </h2>
      <p className="font-semibold">{job.company.name}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <span>{job.location || "Location not stated"}</span>
        <span>{workModeLabels[job.workMode]}</span>
        <span>{salaryLabel(salary)}</span>
      </p>
      <div className="rounded-lg bg-accent p-3">
        <h3 className="font-semibold">{job.fitSummary}</h3>
        {job.reasons.length > 0 && (
          <ul className="list-disc ps-5 text-sm">
            {job.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        )}
      </div>
      {missing.length > 0 && (
        <div>
          <h3 className="font-semibold">Missing information</h3>
          <ul className="list-disc ps-5 text-sm">
            {missing.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-1 grid justify-items-start gap-3 border-t border-divider pt-3">
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <span>{providerNames[job.source]}</span>
          <span>
            First seen <CheckTime value={job.firstSeenAt} />
          </span>
          <span>
            Checked <CheckTime value={job.lastCheckedAt} />
          </span>
        </p>
        <a
          className="min-h-11 rounded-lg border border-(--primary-border) bg-primary px-3 py-2 font-semibold hover:bg-primary-hover"
          href={job.applyUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Apply on the employer&apos;s site
          <span className="sr-only">
            {" "}
            for {job.title} at {job.company.name}
          </span>
          <span className="text-sm font-normal"> (opens in a new tab)</span>
        </a>
      </div>
    </li>
  );
}

export function ResultsLoading() {
  return (
    <p className={noticeClass} role="status">
      Loading results…
    </p>
  );
}

export default async function JobResults({
  criteria,
}: {
  criteria: SearchCriteria;
}) {
  await connection();
  const result = await searchJobsAction(criteria);
  if (!result.ok) {
    return (
      <div className={noticeClass}>
        <p role="status">We couldn&apos;t load results. Try again.</p>
        <a
          className="inline-flex min-h-11 items-center underline underline-offset-4"
          href={searchHref("/jobs", criteria)}
        >
          Try again
        </a>
      </div>
    );
  }

  const { results } = result.data;
  const { resultCount, oldestCheckAt, partialCoverage } = result.meta;
  const checks = results.map((job) => job.lastCheckedAt).sort();
  const oldest = checks[0];
  const newest = checks.at(-1);

  return (
    <>
      <div
        className="flex flex-wrap gap-x-5 gap-y-1 border-t border-divider pt-4 text-muted"
        role="status"
      >
        <strong className="text-foreground">
          {resultCount} {resultCount === 1 ? "result" : "results"}
        </strong>
        {oldest && newest ? (
          <span>
            Jobs checked <CheckRange oldest={oldest} newest={newest} />
          </span>
        ) : (
          oldestCheckAt && (
            <span>
              Oldest catalogue check <CheckTime value={oldestCheckAt} />
            </span>
          )
        )}
      </div>
      {partialCoverage && (
        <p className={noticeClass} role="status">
          Some employers couldn&apos;t be checked just now.
          {oldest && newest && (
            <>
              {" Showing jobs last checked "}
              <CheckRange oldest={oldest} newest={newest} />.
            </>
          )}
        </p>
      )}
      {results.length > 0 ? (
        <ol className="grid gap-4" aria-label="Ranked jobs" role="list">
          {results.map((job) => (
            <JobCard key={job.jobId} job={job} />
          ))}
        </ol>
      ) : (
        <p className={noticeClass} role="status">
          No roles meet all your criteria yet. Try broadening a filter.
        </p>
      )}
    </>
  );
}
