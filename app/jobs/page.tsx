import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHero } from "@/components/ui/page-hero";
import { getUser } from "@/lib/auth/session";
import { DailyJobsLoading, DailyJobsView } from "./daily-jobs-view";

export const metadata: Metadata = {
  title: "Jobs",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

type JobsQuery = Awaited<PageProps<"/jobs">["searchParams"]>;

function toQueryString(query: JobsQuery) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    for (const item of typeof value === "string" ? [value] : (value ?? [])) {
      params.append(name, item);
    }
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

async function JobsForVisitor({ searchParams }: PageProps<"/jobs">) {
  const queryString = toQueryString(await searchParams);
  const user = queryString ? null : await getUser();
  if (!user) redirect(`/search${queryString}`);

  return (
    <>
      <PageHero title="Jobs" />
      <Suspense fallback={<DailyJobsLoading />}>
        <DailyJobsView userId={user.id} />
      </Suspense>
    </>
  );
}

export default function JobsPage(props: PageProps<"/jobs">) {
  return (
    <div className="site-content pb-8 [overflow-wrap:anywhere]">
      <Suspense
        fallback={
          <>
            <PageHero title="Jobs" />
            <DailyJobsLoading />
          </>
        }
      >
        <JobsForVisitor {...props} />
      </Suspense>
    </div>
  );
}
