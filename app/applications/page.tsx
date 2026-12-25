import type { Metadata } from "next";
import { loadTrackedApplicationsPage } from "@/app/actions/tracked-applications";
import { ApplicationTracker } from "@/components/applications/ApplicationTracker";
import SignedInPage from "@/components/SignedInPage";
import { parseTrackerFilter } from "@/lib/applications/tracker-filter";

export const metadata: Metadata = {
  title: "Applications",
  robots: { index: false, follow: false },
};

export default function ApplicationsPage({
  searchParams,
}: PageProps<"/applications">) {
  return (
    <SignedInPage
      path="/applications"
      title="Applications"
      lede="A private record of what you’ve done. Statuses are yours to set."
    >
      {async (user) => {
        const filter = parseTrackerFilter((await searchParams).status);
        return (
          <ApplicationTracker
            key={filter ?? "all"}
            initial={await loadTrackedApplicationsPage(user.id, filter)}
            filter={filter}
          />
        );
      }}
    </SignedInPage>
  );
}
