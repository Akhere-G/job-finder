import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHero } from "@/components/ui/page-hero";
import { SavedSearchEditor } from "@/components/searches/SavedSearchEditor";
import { requireUser } from "@/lib/auth/session";
import { cvImportOptions } from "@/lib/cv/cv-import-options";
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

  return (
    <SavedSearchEditor
      mode="create"
      initialValues={values}
      cvImport={cvImportOptions(true)}
    />
  );
}

export default function NewSearchPage(props: PageProps<"/searches/new">) {
  return (
    <div className="site-content pb-8">
      <PageHero
        title="New saved search"
        lede="Name it, set the criteria, and we’ll run it straight away."
      />
      <div className="max-w-3xl">
        <Suspense fallback={<p role="status">Loading…</p>}>
          <NewSearch {...props} />
        </Suspense>
      </div>
    </div>
  );
}
