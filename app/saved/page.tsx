import type { Metadata } from "next";
import { SavedJobsList } from "./saved-jobs-list";

export const metadata: Metadata = {
  title: "Saved jobs",
  robots: { index: false, follow: false },
};

export default function SavedPage() {
  return (
    <div className="site-content py-8 sm:py-12">
      <header className="border-b border-divider pb-5 sm:pb-6">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Saved jobs
        </h1>
        <p className="mt-3 text-muted">Jobs you’ve saved in this browser.</p>
      </header>
      <SavedJobsList />
    </div>
  );
}
