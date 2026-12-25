import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RunHistory } from "@/components/searches/RunHistory";
import { RunProgress } from "@/components/searches/RunProgress";
import { RunResults } from "@/components/searches/RunResults";
import { SavedSearchActions } from "@/components/searches/SavedSearchActions";
import { SavedSearchEditor } from "@/components/searches/SavedSearchEditor";
import { cvImportOptions } from "@/lib/cv/cv-import-options";
import { SearchStatusBadge } from "@/components/searches/SearchStatusBadge";
import SearchAlertsSwitch from "@/components/searches/SearchAlertsSwitch";
import { Banner } from "@/components/ui/banner";
import { PageHero } from "@/components/ui/page-hero";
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

const PAUSED_NOTICE =
  "This search is paused. It won’t run or send emails until you resume it.";
const DIGEST_HINT = "One email a day, only when there are new matches.";
const sectionHeading =
  "text-section leading-tight font-extrabold tracking-[-0.02em]";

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
      <Link
        href="/searches"
        className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
      >
        ← Saved searches
      </Link>
      <PageHero title={savedSearch.name}>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted [overflow-wrap:anywhere]">
          <SearchStatusBadge status={savedSearch.status} />
          {summariseCriteria(criteria).join(" · ")}
        </p>
        <div className="mt-3">
          <SavedSearchActions
            searchId={savedSearch.id}
            name={savedSearch.name}
            status={savedSearch.status}
          />
        </div>
      </PageHero>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
        <div className="min-w-0">
          <section aria-labelledby="matches-heading" className="grid gap-3">
            <h2 id="matches-heading" className={sectionHeading}>
              Latest matches
            </h2>
            {savedSearch.status === "paused" && (
              <Banner>
                <p>{PAUSED_NOTICE}</p>
              </Banner>
            )}
            <RunResults
              results={results}
              resultsRun={resultsRun ? toRunSummary(resultsRun) : null}
              newestRun={newestRun ? { status: newestRun.status } : null}
            />
            {newestRun && isUnfinishedRun(newestRun.status) && (
              <RunProgress searchId={savedSearch.id} runId={newestRun.id} />
            )}
          </section>
          {!isArchived && (
            <details id="edit" className="mt-7 border-t border-divider pt-2">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-lg font-bold">
                Edit criteria
              </summary>
              <div className="grid gap-3 pt-3">
                <p className="text-muted">Saving a change starts a new run.</p>
                <SavedSearchEditor
                  key={savedSearch.criteriaVersion}
                  mode="edit"
                  searchId={savedSearch.id}
                  initialName={savedSearch.name}
                  criteriaVersion={savedSearch.criteriaVersion}
                  initialValues={criteriaToSearchValues(criteria)}
                  cvImport={cvImportOptions(true)}
                />
              </div>
            </details>
          )}
        </div>
        <aside className="grid content-start gap-8 lg:border-l lg:border-divider lg:pl-8">
          {!isArchived && (
            <section aria-labelledby="digest-heading" className="grid gap-2">
              <h2 id="digest-heading" className={sectionHeading}>
                Email digest
              </h2>
              <p className="text-muted">{DIGEST_HINT}</p>
              <SearchAlertsSwitch
                searchId={savedSearch.id}
                initialEnabled={savedSearch.alertsEnabled}
              />
            </section>
          )}
          <section aria-labelledby="runs-heading" className="grid gap-2">
            <h2 id="runs-heading" className={sectionHeading}>
              Run history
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
        </aside>
      </div>
    </>
  );
}

export default function SearchPage(props: PageProps<"/searches/[searchId]">) {
  return (
    <div className="site-content pb-8">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <SavedSearchPage {...props} />
      </Suspense>
    </div>
  );
}
