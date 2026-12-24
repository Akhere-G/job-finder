import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/ui/page-hero";
import type { SavedApplicationsPage } from "@/components/applications/application-requests";
import { loadSavedApplicationsAction } from "@/app/actions/saved-applications";
import { AccountSavedJobs } from "./account-saved-jobs";
import { SavedJobsImportOffer } from "./saved-jobs-import-offer";
import { SavedJobsList } from "./saved-jobs-list";

export const metadata: Metadata = {
  title: "Saved jobs",
  robots: { index: false, follow: false },
};

function savedJobsKey({ applications, nextCursor }: SavedApplicationsPage) {
  return [nextCursor, ...applications.map(({ jobId }) => jobId)].join(",");
}

function SavedLayout({
  lede,
  rail,
  children,
}: {
  lede: string;
  rail: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <PageHero title="Saved jobs" lede={lede} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
        <section aria-labelledby="saved-jobs-heading" className="min-w-0">
          {children}
        </section>
        <aside className="lg:border-l lg:border-divider lg:pl-8">{rail}</aside>
      </div>
    </>
  );
}

function RailCard({
  heading,
  body,
  action,
}: {
  heading: string;
  body: string;
  action: ReactNode;
}) {
  return (
    <section aria-labelledby="saved-rail-heading">
      <h2
        id="saved-rail-heading"
        className="text-section leading-tight font-extrabold tracking-[-0.02em]"
      >
        {heading}
      </h2>
      <p className="mt-1 mb-3.5 text-muted">{body}</p>
      {action}
    </section>
  );
}

async function SavedContent() {
  const saved = await loadSavedApplicationsAction();
  if (!saved) {
    return (
      <SavedLayout
        lede="Roles you’ve saved in this browser."
        rail={
          <RailCard
            heading="Keep them everywhere"
            body="Create an account to keep saved jobs across devices and track applications."
            action={
              <Button asChild>
                <Link href="/sign-up">Create an account</Link>
              </Button>
            }
          />
        }
      >
        <SavedJobsList />
      </SavedLayout>
    );
  }

  return (
    <SavedLayout
      lede="Roles you’ve saved to your account."
      rail={
        <RailCard
          heading="Next steps"
          body="Keep a light record of what you did."
          action={
            <Button asChild variant="secondary">
              <Link href="/applications">Open Applications</Link>
            </Button>
          }
        />
      }
    >
      <SavedJobsImportOffer />
      <AccountSavedJobs key={savedJobsKey(saved)} initial={saved} />
    </SavedLayout>
  );
}

export default function SavedPage() {
  return (
    <div className="site-content pb-8">
      <Suspense
        fallback={
          <>
            <PageHero title="Saved jobs" />
            <p role="status" className="text-muted">
              Loading saved jobs…
            </p>
          </>
        }
      >
        <SavedContent />
      </Suspense>
    </div>
  );
}
