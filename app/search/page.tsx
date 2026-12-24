import type { Metadata } from "next";
import { Suspense } from "react";
import { readSearchValues } from "@/lib/search/search-query";
import CatalogueCoverage from "@/components/catalogue/CatalogueCoverage";
import SearchForm from "./SearchForm";

export const metadata: Metadata = {
  title: "Find UK jobs",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function SearchFormFromUrl({ searchParams }: PageProps<"/search">) {
  const values = readSearchValues(await searchParams);
  return <SearchForm key={JSON.stringify(values)} initialValues={values} />;
}

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <div className="site-content max-w-168 py-8 sm:py-16">
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
        Find UK jobs
      </h1>
      <p className="mb-7 text-muted">
        Choose the roles and work setup you&apos;re looking for.
      </p>
      <Suspense fallback={<p role="status">Loading search form…</p>}>
        <SearchFormFromUrl {...props} />
      </Suspense>
      <Suspense fallback={null}>
        <CatalogueCoverage className="mt-6 text-muted" />
      </Suspense>
    </div>
  );
}
