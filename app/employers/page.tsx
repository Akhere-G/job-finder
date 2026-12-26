import type { Metadata } from "next";
import { Suspense } from "react";
import EmployerDirectory from "@/components/catalogue/EmployerDirectory";
import { PageCard } from "@/components/ui/page-card";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { readDirectoryQuery } from "@/lib/search/employer-directory-query";

const LOADING_ROWS = 6;

export const metadata: Metadata = {
  title: "Employers we cover",
  description: "The UK tech employers BuzzScout searches.",
};

async function DirectoryFromUrl({ searchParams }: PageProps<"/employers">) {
  const query = readDirectoryQuery(await searchParams);
  return <EmployerDirectory query={query} />;
}

export default function EmployersPage(props: PageProps<"/employers">) {
  return (
    <div className="site-content max-w-192 py-8 [overflow-wrap:anywhere] sm:py-16">
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
        Employers we cover
      </h1>
      <Suspense
        fallback={
          <PageCard padded={false}>
            <SkeletonRows rows={LOADING_ROWS} label="Loading employers" />
          </PageCard>
        }
      >
        <DirectoryFromUrl {...props} />
      </Suspense>
    </div>
  );
}
