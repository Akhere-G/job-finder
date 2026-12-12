import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { searchJobsAction } from "@/app/actions/search";
import type { SearchCriteria } from "@/lib/search/criteria";
import {
  parseSearchValues,
  readSearchValues,
  searchHref,
} from "@/lib/search/search-query";
import "../search/search.css";

export const metadata: Metadata = {
  title: "Search results",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function JobList({ criteria }: { criteria: SearchCriteria }) {
  await connection();
  const result = await searchJobsAction(criteria);
  if (!result.ok) return <p role="status">{result.error.message}</p>;

  const jobs = result.data.results;
  return (
    <>
      {result.meta.partialCoverage && (
        <p role="status">Some employers couldn&apos;t be checked.</p>
      )}
      {jobs.length === 0 ? (
        <p role="status">
          No roles meet all your criteria yet. Try broadening a filter.
        </p>
      ) : (
        <ul className="search-page__jobs">
          {jobs.map((job) => (
            <li key={job.jobId}>
              <h2>{job.title}</h2>
              <p>
                {[job.company.name, job.location].filter(Boolean).join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function JobsFromUrl({ searchParams }: PageProps<"/jobs">) {
  const criteria = parseSearchValues(readSearchValues(await searchParams));

  if (!criteria.success) {
    return (
      <>
        <p>Enter your search criteria to see jobs.</p>
        <Link href="/search">Start a search</Link>
      </>
    );
  }

  return (
    <>
      <Link href={searchHref("/search", criteria.data)}>Edit search</Link>
      <Suspense fallback={<p role="status">Loading results…</p>}>
        <JobList criteria={criteria.data} />
      </Suspense>
    </>
  );
}

export default function JobsPage(props: PageProps<"/jobs">) {
  return (
    <div className="search-page">
      <div className="search-page__content">
        <h1>Search results</h1>
        <Suspense fallback={<p role="status">Loading results…</p>}>
          <JobsFromUrl {...props} />
        </Suspense>
      </div>
    </div>
  );
}
