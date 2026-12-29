import Link from "next/link";
import { DailyJobs } from "@/components/jobs/DailyJobs";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { StateBlock } from "@/components/ui/state-block";
import { loadDailyJobsPage, type DailyJobsPage } from "./daily-jobs-page";

const LOADING_ROWS = 3;

export function DailyJobsLoading() {
  return (
    <PageCard padded={false}>
      <SkeletonRows
        rows={LOADING_ROWS}
        trailing
        label="Finding today’s matches…"
      />
    </PageCard>
  );
}

function DailyJobsError() {
  return (
    <PageCard padded={false}>
      <StateBlock
        role="alert"
        mood="worried"
        title="We couldn’t load your jobs"
        actions={
          <Button asChild>
            <Link href="/jobs">Try again</Link>
          </Button>
        }
      >
        Something went wrong on our side. Your matches are safe; try again in a
        moment.
      </StateBlock>
    </PageCard>
  );
}

function NoProfileYet() {
  return (
    <PageCard padded={false}>
      <StateBlock
        mood="searching"
        title="Tell us what you’re looking for"
        actions={
          <>
            <Button asChild>
              <Link href="/profile">Set up my profile</Link>
            </Button>
            <Button asChild variant="quiet">
              <Link href="/search">Search all jobs</Link>
            </Button>
          </>
        }
      >
        Your profile decides your daily jobs: the roles you want, your pay and
        how far you’ll travel. It takes a few minutes.
      </StateBlock>
    </PageCard>
  );
}

function NoJobsYet() {
  return (
    <PageCard padded={false}>
      <StateBlock
        mood="rest"
        title="No new jobs today"
        actions={
          <>
            <Button asChild>
              <Link href="/search">Search all jobs</Link>
            </Button>
            <Button asChild variant="quiet">
              <Link href="/profile">Widen your distance</Link>
            </Button>
          </>
        }
      >
        Nothing new suited your role, experience and level. We’ll look again
        tomorrow morning.
      </StateBlock>
    </PageCard>
  );
}

async function loadPage(userId: string): Promise<DailyJobsPage | null> {
  try {
    return await loadDailyJobsPage(userId);
  } catch (error) {
    console.error(
      JSON.stringify({
        code: "DAILY_JOBS_UNAVAILABLE",
        error: error instanceof Error ? error.name : "UnknownError",
      }),
    );
    return null;
  }
}

export async function DailyJobsView({ userId }: { userId: string }) {
  const page = await loadPage(userId);
  if (!page) return <DailyJobsError />;
  if (page.kind === "no_profile") return <NoProfileYet />;
  if (page.days.length === 0) return <NoJobsYet />;
  return (
    <DailyJobs
      today={page.today}
      days={page.days}
      todaysJobs={page.todaysJobs}
      profileSummary={page.profileSummary}
    />
  );
}
