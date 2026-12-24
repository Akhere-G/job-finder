import type { Metadata } from "next";
import Link from "next/link";
import SignedInPage from "@/components/SignedInPage";
import { SavedSearchList } from "@/components/searches/SavedSearchList";
import { db } from "@/db/client";
import { listOwnedSavedSearches } from "@/lib/searches/saved-search-queries";
import { criteriaOf, toRunSummary } from "@/lib/searches/saved-search-view";

export const metadata: Metadata = {
  title: "Saved searches",
  robots: { index: false, follow: false },
};

async function SavedSearches({ userId }: { userId: string }) {
  const found = await listOwnedSavedSearches(db, userId);
  const searches = found.map(({ savedSearch, latestRun }) => ({
    id: savedSearch.id,
    name: savedSearch.name,
    status: savedSearch.status,
    criteria: criteriaOf(savedSearch.criteria),
    latestRun: latestRun ? toRunSummary(latestRun) : null,
  }));

  return (
    <div className="mt-6 grid gap-6">
      <Link
        className="inline-flex min-h-11 items-center justify-self-start rounded-md border border-(--primary-border) px-4 font-semibold"
        href="/searches/new"
      >
        New saved search
      </Link>
      <SavedSearchList searches={searches} />
    </div>
  );
}

export default function SearchesPage() {
  return (
    <SignedInPage path="/searches" title="Saved searches" requiresProfile>
      {(user) => <SavedSearches userId={user.id} />}
    </SignedInPage>
  );
}
