import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { JobTime } from "@/app/jobs/job-presentation";
import { RunResults } from "@/components/searches/RunResults";
import { db } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { summariseCriteria } from "@/lib/searches/criteria-summary";
import { loadRunDetail } from "@/lib/searches/saved-search-detail";
import { criteriaOf, toRunSummary } from "@/lib/searches/saved-search-view";

export const metadata: Metadata = {
  title: "Past run",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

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
        className="mb-4 inline-flex min-h-11 items-center underline underline-offset-4"
        href={`/searches/${savedSearch.id}`}
      >
        Back to {savedSearch.name}
      </Link>
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight sm:text-5xl">
        Past run
      </h1>
      <p className="mb-1 text-muted">
        Requested <JobTime value={run.requestedAt.toISOString()} />
      </p>
      <p className="mb-6 text-muted [overflow-wrap:anywhere]">
        Criteria used:{" "}
        {summariseCriteria(criteriaOf(run.criteriaSnapshot)).join(" · ")}
      </p>
      <div className="grid gap-4">
        <h2 className="text-2xl leading-tight font-bold">Results</h2>
        <RunResults
          results={results}
          resultsRun={isComplete ? toRunSummary(run) : null}
          newestRun={isComplete ? null : { status: run.status }}
        />
      </div>
    </>
  );
}

export default function PastRunPage(
  props: PageProps<"/searches/[searchId]/runs/[runId]">,
) {
  return (
    <div className="site-content py-8 sm:py-12">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <PastRun {...props} />
      </Suspense>
    </div>
  );
}
