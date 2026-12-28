import type { Metadata } from "next";
import { Suspense } from "react";
import EmployerDetail from "@/components/catalogue/EmployerDetail";
import { PageCard } from "@/components/ui/page-card";
import { PageHeroSkeleton } from "@/components/ui/page-hero";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { readPageParam } from "@/lib/search/employer-directory-query";

const LOADING_ROWS = 5;

export const metadata: Metadata = {
  title: "Employer",
  description: "Open UK tech roles at an employer BuzzScout covers.",
};

async function EmployerFromUrl({
  params,
  searchParams,
}: PageProps<"/employers/[employerId]">) {
  const [{ employerId }, query] = await Promise.all([params, searchParams]);
  return <EmployerDetail employerId={employerId} page={readPageParam(query)} />;
}

export default function EmployerPage(
  props: PageProps<"/employers/[employerId]">,
) {
  return (
    <div className="site-content pb-8 [overflow-wrap:anywhere]">
      <Suspense
        fallback={
          <>
            <PageHeroSkeleton lede />
            <PageCard padded={false}>
              <SkeletonRows rows={LOADING_ROWS} label="Loading employer" />
            </PageCard>
          </>
        }
      >
        <EmployerFromUrl {...props} />
      </Suspense>
    </div>
  );
}
