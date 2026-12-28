import type { Metadata } from "next";
import { Suspense } from "react";
import EmployerDirectory from "@/components/catalogue/EmployerDirectory";
import { PageCard } from "@/components/ui/page-card";
import { PageHero } from "@/components/ui/page-hero";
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
    <div className="site-content pb-8 [overflow-wrap:anywhere]">
      <PageHero title="Employers" />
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
