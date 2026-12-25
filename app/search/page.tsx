import type { Metadata } from "next";
import { Suspense } from "react";
import { BulletList } from "@/components/ui/bullet-list";
import { PageHero } from "@/components/ui/page-hero";
import { ScoutNote } from "@/components/ui/scout-note";
import { getUser } from "@/lib/auth/session";
import { cvImportOptions } from "@/lib/cv/cv-import-options";
import { readSearchValues } from "@/lib/search/search-query";
import CatalogueCoverage from "@/components/catalogue/CatalogueCoverage";
import SearchForm from "./SearchForm";

export const metadata: Metadata = {
  title: "Find your next role",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

const TIPS = [
  "Add related titles (“Platform Engineer”) to widen results.",
  "Leave salary empty if you don't want it to filter roles.",
  "Unknown locations and salaries are shown and labelled, never hidden.",
];

async function SearchFormFromUrl({ searchParams }: PageProps<"/search">) {
  const values = readSearchValues(await searchParams);
  const cvImport = cvImportOptions((await getUser()) !== null);
  return (
    <SearchForm
      key={JSON.stringify(values)}
      initialValues={values}
      cvImport={cvImport}
    />
  );
}

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <div className="site-content pb-8">
      <PageHero
        title="Find your next role"
        lede="Only roles, location and work mode are required."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
        <div className="min-w-0 max-w-168">
          <Suspense fallback={<p role="status">Loading search form…</p>}>
            <SearchFormFromUrl {...props} />
          </Suspense>
          <Suspense fallback={null}>
            <CatalogueCoverage className="mt-6 text-muted" />
          </Suspense>
        </div>
        <aside className="grid content-start gap-8 lg:border-l lg:border-divider lg:pl-8">
          <section aria-labelledby="tips-heading">
            <h2
              id="tips-heading"
              className="text-section leading-tight font-extrabold tracking-[-0.02em]"
            >
              Tips
            </h2>
            <BulletList items={TIPS} className="mt-3" />
          </section>
          <ScoutNote>
            A few details now help us bring you better matches.
          </ScoutNote>
        </aside>
      </div>
    </div>
  );
}
