import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import * as z from "zod";
import { db } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { getOwnedSavedSearch } from "@/lib/searches/get-saved-search";
import SavedSearchResults from "./saved-search-results";

export const metadata: Metadata = {
  title: "Search",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function SavedSearchPage({ params }: PageProps<"/searches/[searchId]">) {
  const { searchId } = await params;
  const user = await requireUser(`/searches/${searchId}`);
  const parsedId = z.uuid().safeParse(searchId);
  const savedSearch = parsedId.success
    ? await getOwnedSavedSearch(db, user.id, parsedId.data)
    : null;
  if (!savedSearch) notFound();

  return (
    <>
      <h1 className="mb-6 text-4xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere] sm:text-5xl">
        {savedSearch.name}
      </h1>
      <div className="grid gap-4">
        <SavedSearchResults
          latestRun={savedSearch.latestRun}
          matches={savedSearch.matches}
        />
      </div>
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
