import type { Metadata } from "next";
import { Suspense } from "react";
import { PageCard } from "@/components/ui/page-card";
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

export default function JobDetailPage(props: PageProps<"/jobs/[jobId]">) {
  return (
    <div className="site-content pb-8">
      <Suspense
        fallback={
          <PageCard className="mt-14">
            <SkeletonRows rows={5} label="Loading job details" />
          </PageCard>
        }
      >
        <JobDetail {...props} />
      </Suspense>
    </div>
  );
}
