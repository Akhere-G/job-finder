import type { Metadata } from "next";
import { Suspense } from "react";
import { SavedSearchEditor } from "@/components/searches/SavedSearchEditor";
import { requireUser } from "@/lib/auth/session";
import {
  parseSearchValues,
  readSearchValues,
  searchHref,
} from "@/lib/search/search-query";

const NEW_SEARCH_PATH = "/searches/new";

export const metadata: Metadata = {
  title: "New saved search",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function NewSearch({ searchParams }: PageProps<"/searches/new">) {
  const values = readSearchValues(await searchParams);
  const parsed = parseSearchValues(values);
  await requireUser(
    parsed.success ? searchHref(NEW_SEARCH_PATH, parsed.data) : NEW_SEARCH_PATH,
  );

  return <SavedSearchEditor mode="create" initialValues={values} />;
}

export default function NewSearchPage(props: PageProps<"/searches/new">) {
  return (
    <div className="site-content max-w-168 py-8 sm:py-12">
      <h1 className="mb-6 text-4xl leading-tight font-bold tracking-tight sm:text-5xl">
        New saved search
      </h1>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <NewSearch {...props} />
      </Suspense>
    </div>
  );
}
