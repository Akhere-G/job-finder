import type { Metadata } from "next";
import { Suspense } from "react";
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

async function SavedContent() {
  const saved = await loadSavedApplicationsAction();
  if (!saved) {
    return (
      <>
        <p className="mt-3 text-muted">Jobs you’ve saved in this browser.</p>
        <SavedJobsList />
      </>
    );
  }

  return (
    <>
      <p className="mt-3 text-muted">Jobs you’ve saved to your account.</p>
      <SavedJobsImportOffer />
      <AccountSavedJobs key={savedJobsKey(saved)} initial={saved} />
    </>
  );
}

export default function SavedPage() {
  return (
    <div className="site-content py-8 sm:py-12">
      <header className="border-b border-divider pb-5 sm:pb-6">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Saved jobs
        </h1>
        <Suspense
          fallback={
            <p role="status" className="mt-3 text-muted">
              Loading saved jobs…
            </p>
          }
        >
          <SavedContent />
        </Suspense>
      </header>
    </div>
  );
}
