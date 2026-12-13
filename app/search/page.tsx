import type { Metadata } from "next";
import { Suspense } from "react";
import { readSearchValues } from "@/lib/search/search-query";
import SearchForm from "./search-form";
import "./search.css";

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
    <div className="search-page">
      <div className="search-page__content">
        <h1>Find UK jobs</h1>
        <p className="search-page__intro">
          Choose the roles and work setup you&apos;re looking for.
        </p>
        <Suspense fallback={<p role="status">Loading search form…</p>}>
          <SearchFormFromUrl {...props} />
        </Suspense>
      </div>
    </div>
  );
}
