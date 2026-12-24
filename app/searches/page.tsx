import type { Metadata } from "next";
import Link from "next/link";
import SignedInPage from "@/components/SignedInPage";
import { SavedSearchList } from "@/components/searches/SavedSearchList";
import { BulletList } from "@/components/ui/bullet-list";
import { Button } from "@/components/ui/button";
import { db } from "@/db/client";
import { listOwnedSavedSearches } from "@/lib/searches/saved-search-queries";
import { criteriaOf, toRunSummary } from "@/lib/searches/saved-search-view";

export const metadata: Metadata = {
  title: "Saved searches",
  robots: { index: false, follow: false },
};

const HOW_SEARCHES_WORK = [
  "Run now refreshes matches, up to 10 times an hour.",
  "Pause stops runs and email digests. History stays.",
  "Archive hides the search. You can restore it.",
];

async function SavedSearches({ userId }: { userId: string }) {
  const found = await listOwnedSavedSearches(db, userId);
  const searches = found.map(({ savedSearch, latestRun }) => ({
    id: savedSearch.id,
    name: savedSearch.name,
    status: savedSearch.status,
    alertsEnabled: savedSearch.alertsEnabled,
    criteria: criteriaOf(savedSearch.criteria),
    latestRun: latestRun ? toRunSummary(latestRun) : null,
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
      <section aria-labelledby="your-searches-heading" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="your-searches-heading"
              className="text-section leading-tight font-extrabold tracking-[-0.02em]"
            >
              Your searches
            </h2>
            <p className="mt-1 text-muted">Active first, then paused.</p>
          </div>
          <Button asChild>
            <Link href="/searches/new">New saved search</Link>
          </Button>
        </div>
        <SavedSearchList searches={searches} />
      </section>
      <aside
        aria-labelledby="how-searches-work-heading"
        className="lg:border-l lg:border-divider lg:pl-8"
      >
        <h2
          id="how-searches-work-heading"
          className="mb-3 text-section leading-tight font-extrabold tracking-[-0.02em]"
        >
          How searches work
        </h2>
        <BulletList items={HOW_SEARCHES_WORK} />
      </aside>
    </div>
  );
}

export default function SearchesPage() {
  return (
    <SignedInPage
      path="/searches"
      title="Saved searches"
      lede="Each search runs on its own. Pause or archive any of them without losing history."
      requiresProfile
    >
      {(user) => <SavedSearches userId={user.id} />}
    </SignedInPage>
  );
}
