import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { loadTrackedApplicationsPage } from "@/app/actions/tracked-applications";
import { ApplicationTracker } from "@/components/applications/ApplicationTracker";
import SignedInPage from "@/components/SignedInPage";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { StateBlock } from "@/components/ui/state-block";
import {
  parseTrackerFilter,
  trackerHref,
  type TrackerFilter,
} from "@/lib/applications/tracker-filter";

const LOADING_ROWS = 4;

export const metadata: Metadata = {
  title: "Applications",
  robots: { index: false, follow: false },
};

function ApplicationsLoading() {
  return (
    <PageCard padded={false}>
      <SkeletonRows
        rows={LOADING_ROWS}
        trailing
        label="Loading your applications"
      />
    </PageCard>
  );
}

function ApplicationsError({ filter }: { filter?: TrackerFilter }) {
  return (
    <PageCard padded={false}>
      <StateBlock
        role="alert"
        mood="worried"
        title="We couldn’t load your applications"
        actions={
          <Button asChild>
            <Link href={trackerHref(filter)}>Try again</Link>
          </Button>
        }
      >
        Nothing has been lost. Try again in a moment.
      </StateBlock>
    </PageCard>
  );
}

async function loadInitialPage(userId: string, filter?: TrackerFilter) {
  try {
    return await loadTrackedApplicationsPage(userId, filter);
  } catch (error) {
    console.error(
      JSON.stringify({
        code: "APPLICATIONS_UNAVAILABLE",
        error: error instanceof Error ? error.name : "UnknownError",
      }),
    );
    return null;
  }
}

async function ApplicationsContent({
  userId,
  filter,
}: {
  userId: string;
  filter?: TrackerFilter;
}) {
  const initial = await loadInitialPage(userId, filter);
  if (!initial) return <ApplicationsError filter={filter} />;
  return (
    <ApplicationTracker
      key={filter ?? "all"}
      initial={initial}
      filter={filter}
    />
  );
}

export default function ApplicationsPage({
  searchParams,
}: PageProps<"/applications">) {
  return (
    <SignedInPage path="/applications" title="Applications">
      {async (user) => {
        const filter = parseTrackerFilter((await searchParams).status);
        return (
          <Suspense key={filter ?? "all"} fallback={<ApplicationsLoading />}>
            <ApplicationsContent userId={user.id} filter={filter} />
          </Suspense>
        );
      }}
    </SignedInPage>
  );
}
