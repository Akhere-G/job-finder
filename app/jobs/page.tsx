import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SaveSearchLink } from "@/components/searches/SaveSearchLink";
import { getUser } from "@/lib/auth/session";
import { readResultView } from "@/lib/search/result-view";
import {
  parseSearchValues,
  readSearchValues,
  searchHref,
} from "@/lib/search/search-query";
import JobResults, { ResultsLoading } from "./job-results";

export const metadata: Metadata = {
  title: "Search results",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function JobsFromUrl({ searchParams }: PageProps<"/jobs">) {
  const query = await searchParams;
  const criteria = parseSearchValues(readSearchValues(query));
  const view = readResultView(query);

  if (!criteria.success) {
    return (
      <div className="rounded-lg border border-divider bg-surface p-4">
        <p>Enter your search criteria to see jobs.</p>
        <Link
          className="inline-flex min-h-11 items-center underline underline-offset-4"
          href="/search"
        >
          Start a search
        </Link>
      </div>
    );
  }

  const user = await getUser();

  return (
    <div className="grid gap-4">
      <nav className="flex flex-wrap gap-x-5" aria-label="Search results">
        <Link
          className="inline-flex min-h-11 items-center underline underline-offset-4"
          href={searchHref("/search", criteria.data)}
        >
          Edit search
        </Link>
        <Link
          className="inline-flex min-h-11 items-center underline underline-offset-4"
          href="/saved"
        >
          Saved jobs
        </Link>
        <SaveSearchLink criteria={criteria.data} signedIn={user !== null} />
      </nav>
      <Suspense fallback={<ResultsLoading />}>
        <JobResults criteria={criteria.data} view={view} />
      </Suspense>
    </div>
  );
}

export default function JobsPage(props: PageProps<"/jobs">) {
  return (
    <div className="site-content py-8 [overflow-wrap:anywhere] sm:py-16">
      <h1 className="mb-4 text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
        Search results
      </h1>
      <Suspense fallback={<ResultsLoading />}>
        <JobsFromUrl {...props} />
      </Suspense>
    </div>
  );
}
