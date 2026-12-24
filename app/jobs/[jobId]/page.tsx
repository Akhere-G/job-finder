import type { Metadata } from "next";
import { Suspense } from "react";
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
          <p role="status" className="mt-6 text-muted">
            Loading job details…
          </p>
        }
      >
        <JobDetail {...props} />
      </Suspense>
    </div>
  );
}
