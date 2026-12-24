import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RunHistory } from "@/components/searches/RunHistory";
import { RunProgress } from "@/components/searches/RunProgress";
import { RunResults } from "@/components/searches/RunResults";
import { SavedSearchActions } from "@/components/searches/SavedSearchActions";
import { SavedSearchEditor } from "@/components/searches/SavedSearchEditor";
import SearchAlertsSwitch from "@/components/searches/SearchAlertsSwitch";
import { db } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { criteriaToSearchValues } from "@/lib/search/search-query";
import { summariseCriteria } from "@/lib/searches/criteria-summary";
import { loadSavedSearchDetail } from "@/lib/searches/saved-search-detail";
import { criteriaOf, toRunSummary } from "@/lib/searches/saved-search-view";

export const metadata: Metadata = {
  title: "Search",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

function isUnfinishedRun(status: string): boolean {
  return status === "pending" || status === "running";
}

const STATUS_LABELS = {
  active: "Active",
  paused: "Paused",
  archived: "Archived",
} as const;

async function SavedSearchPage({ params }: PageProps<"/searches/[searchId]">) {
  const { searchId } = await params;
  const user = await requireUser(`/searches/${searchId}`);
  const detail = await loadSavedSearchDetail(db, user.id, searchId);
  if (!detail) notFound();

  const { savedSearch, resultsRun, results, newestRun, history } = detail;
  const criteria = criteriaOf(savedSearch.criteria);
  const isArchived = savedSearch.status === "archived";

  return (
    <>
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere] sm:text-5xl">
        {savedSearch.name}
      </h1>
      <p className="mb-1 text-muted [overflow-wrap:anywhere]">
        {summariseCriteria(criteria).join(" · ")}
      </p>
      <p className="mb-4 font-semibold">{STATUS_LABELS[savedSearch.status]}</p>
      <SavedSearchActions
        searchId={savedSearch.id}
        name={savedSearch.name}
        status={savedSearch.status}
      />
      {!isArchived && (
        <div className="mt-4">
          <SearchAlertsSwitch
            searchId={savedSearch.id}
            initialEnabled={savedSearch.alertsEnabled}
          />
        </div>
      )}
      <div className="mt-8 grid gap-4">
        <h2 className="text-2xl leading-tight font-bold">Latest results</h2>
        <RunResults
          results={results}
          resultsRun={resultsRun ? toRunSummary(resultsRun) : null}
          newestRun={newestRun ? { status: newestRun.status } : null}
        />
        {newestRun && isUnfinishedRun(newestRun.status) && (
          <RunProgress searchId={savedSearch.id} runId={newestRun.id} />
        )}
      </div>
      {!isArchived && (
        <section className="mt-10 grid gap-4" aria-labelledby="edit-heading">
          <h2 id="edit-heading" className="text-2xl leading-tight font-bold">
            Edit search
          </h2>
          <SavedSearchEditor
            key={savedSearch.criteriaVersion}
            mode="edit"
            searchId={savedSearch.id}
            initialName={savedSearch.name}
            criteriaVersion={savedSearch.criteriaVersion}
            initialValues={criteriaToSearchValues(criteria)}
          />
        </section>
      )}
      <section className="mt-10 grid gap-2" aria-labelledby="runs-heading">
        <h2 id="runs-heading" className="text-2xl leading-tight font-bold">
          Past runs
        </h2>
        <RunHistory
          searchId={savedSearch.id}
          runs={history.map(({ run, isLatest }) => ({
            id: run.id,
            status: run.status,
            requestedAt: run.requestedAt.toISOString(),
            resultCount: run.resultCount,
            isLatest,
          }))}
        />
      </section>
    </>
  );
}

export default function SearchPage(props: PageProps<"/searches/[searchId]">) {
  return (
    <div className="site-content py-8 sm:py-12">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <SavedSearchPage {...props} />
      </Suspense>
    </div>
  );
}
