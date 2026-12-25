import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SaveSearchLink } from "@/components/searches/SaveSearchLink";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/ui/page-hero";
import { getUser } from "@/lib/auth/session";
import type { SearchCriteria } from "@/lib/search/criteria";
import { ResultsStatusProvider } from "@/components/search/ResultsStatus";
import { readResultView } from "@/lib/search/result-view";
import { parseSearchValues, readSearchValues } from "@/lib/search/search-query";
import { DailyJobsLoading, DailyJobsView } from "./daily-jobs-view";
import JobResults, { ResultsLoading } from "./job-results";
import { YourSearch } from "./your-search";

export const metadata: Metadata = {
  title: "Jobs",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

function resultsTitle({ roles }: SearchCriteria) {
  const [first, ...others] = roles;
  if (others.length === 0) return `Results for ${first.title}`;
  return `Results for ${first.title} and ${others.length} more`;
}

async function JobsFromUrl({ searchParams }: PageProps<"/jobs">) {
  const query = await searchParams;
  const criteria = parseSearchValues(readSearchValues(query));
  const view = readResultView(query);

  if (!criteria.success) {
    const user = await getUser();
    if (user) {
      return (
        <>
          <PageHero title="Jobs" />
          <Suspense fallback={<DailyJobsLoading />}>
            <DailyJobsView userId={user.id} />
          </Suspense>
        </>
      );
    }
    return (
      <>
        <PageHero title="Search results" />
        <p>Enter your search criteria to see jobs.</p>
        <Button asChild className="mt-3">
          <Link href="/search">Start a search</Link>
        </Button>
      </>
    );
  }

  const user = await getUser();
  const saveAction = (
    <SaveSearchLink criteria={criteria.data} signedIn={user !== null} />
  );

  return (
    <ResultsStatusProvider>
      <PageHero title={resultsTitle(criteria.data)} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
        <section aria-labelledby="matches-heading" className="min-w-0">
          <h2 id="matches-heading" className="sr-only">
            Matches
          </h2>
          <details className="group mb-4 rounded-lg border border-divider bg-surface lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2.5 py-1 pr-1 pl-3 text-sm [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <b>Your search</b> ·{" "}
                {criteria.data.roles.map((role) => role.title).join(", ")}
              </span>
              <span className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-3 font-semibold group-open:hidden">
                Edit
              </span>
              <span className="hidden min-h-9 items-center rounded-lg border border-border bg-surface px-3 font-semibold group-open:inline-flex">
                Close
              </span>
            </summary>
            <div className="border-t border-divider p-4">
              <YourSearch
                criteria={criteria.data}
                view={view}
                saveAction={saveAction}
                headingId="your-search-heading-narrow"
                refineId="refine-narrow"
              />
            </div>
          </details>
          <Suspense fallback={<ResultsLoading />}>
            <JobResults criteria={criteria.data} view={view} />
          </Suspense>
        </section>
        <aside className="hidden content-start border-l border-divider pl-8 lg:grid">
          <YourSearch
            criteria={criteria.data}
            view={view}
            saveAction={saveAction}
          />
        </aside>
      </div>
    </ResultsStatusProvider>
  );
}

export default function JobsPage(props: PageProps<"/jobs">) {
  return (
    <div className="site-content pb-8 [overflow-wrap:anywhere]">
      <Suspense fallback={<ResultsLoading />}>
        <JobsFromUrl {...props} />
      </Suspense>
    </div>
  );
}
