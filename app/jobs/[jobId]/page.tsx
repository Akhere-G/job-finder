import type { Metadata } from "next";
import { Suspense } from "react";
import { PageCard } from "@/components/ui/page-card";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { parseSearchValues, readSearchValues } from "@/lib/search/search-query";
import JobDetailView from "./job-detail-view";

export const metadata: Metadata = {
  title: "Job details",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function JobDetail({ params, searchParams }: PageProps<"/jobs/[jobId]">) {
  const [{ jobId }, query] = await Promise.all([params, searchParams]);
  const criteria = parseSearchValues(readSearchValues(query));
  return (
    <JobDetailView
      jobId={jobId}
      criteria={criteria.success ? criteria.data : null}
    />
  );
}

const LOADING_ROWS = 5;

function JobDetailLoading() {
  return (
    <>
      <div aria-hidden="true" className="mt-3 mb-2 h-11" />
      <PageCard>
        <div
          aria-hidden="true"
          className="text-[1.75rem] leading-tight font-extrabold"
        >
          <Skeleton className="my-0 inline-block h-[0.75em] w-[16ch] max-w-full align-middle" />
        </div>
        <SkeletonRows rows={LOADING_ROWS} label="Loading job details" />
      </PageCard>
    </>
  );
}

export default function JobDetailPage(props: PageProps<"/jobs/[jobId]">) {
  return (
    <div className="site-content pb-8">
      <Suspense fallback={<JobDetailLoading />}>
        <JobDetail {...props} />
      </Suspense>
    </div>
  );
}
