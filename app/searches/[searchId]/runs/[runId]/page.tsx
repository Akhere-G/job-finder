import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { JobTime } from "@/app/jobs/job-presentation";
import { RunResults } from "@/components/searches/RunResults";
import { DescriptionList } from "@/components/ui/description-list";
import { PageHero } from "@/components/ui/page-hero";
import { db } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { describeCriteria } from "@/lib/searches/criteria-summary";
import { loadRunDetail } from "@/lib/searches/saved-search-detail";
import { criteriaOf, toRunSummary } from "@/lib/searches/saved-search-view";

export const metadata: Metadata = {
  title: "Past run",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

const sectionHeading =
  "text-section leading-tight font-extrabold tracking-[-0.02em]";

async function PastRun({
  params,
}: PageProps<"/searches/[searchId]/runs/[runId]">) {
  const { searchId, runId } = await params;
  const user = await requireUser(`/searches/${searchId}/runs/${runId}`);
  const detail = await loadRunDetail(db, user.id, searchId, runId);
  if (!detail) notFound();

  const { savedSearch, run, results } = detail;
  const isComplete = run.status === "complete";

  return (
    <>
      <Link
        className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
        href={`/searches/${savedSearch.id}`}
      >
        ← Back to {savedSearch.name}
      </Link>
      <PageHero
        title={
          <>
            Run from <JobTime value={run.requestedAt.toISOString()} />
          </>
        }
        lede={savedSearch.name}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
        <section
          aria-labelledby="run-results-heading"
          className="grid min-w-0 gap-3"
        >
          <h2 id="run-results-heading" className={sectionHeading}>
            Results at the time
          </h2>
          {isComplete && (
            <p className="text-muted">Jobs may have changed since.</p>
          )}
          <RunResults
            results={results}
            resultsRun={isComplete ? toRunSummary(run) : null}
            newestRun={isComplete ? null : { status: run.status }}
          />
        </section>
        <aside
          aria-labelledby="criteria-used-heading"
          className="lg:border-l lg:border-divider lg:pl-8"
        >
          <h2 id="criteria-used-heading" className={`mb-3 ${sectionHeading}`}>
            Criteria used
          </h2>
          <DescriptionList
            items={describeCriteria(criteriaOf(run.criteriaSnapshot))}
          />
        </aside>
      </div>
    </>
  );
}

export default function PastRunPage(
  props: PageProps<"/searches/[searchId]/runs/[runId]">,
) {
  return (
    <div className="site-content pb-8">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <PastRun {...props} />
      </Suspense>
    </div>
  );
}
