import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import OnboardingSteps from "@/components/onboarding/OnboardingSteps";
import { cvImportOptions } from "@/lib/cv/cv-import-options";
import { db } from "@/db/client";
import { ScoutNote } from "@/components/ui/scout-note";
import { TickList } from "@/components/ui/tick-list";
import { hasProfile } from "@/lib/accounts/has-profile";
import { getUser } from "@/lib/auth/session";

const SIGNED_IN_HOME_PATH = "/searches";

const BENEFITS = [
  {
    title: "More relevant matches",
    body: "Ranked by your roles, years, location and work mode.",
  },
  {
    title: "No account needed yet",
    body: "See jobs now; create an account at the end to keep this.",
  },
  { title: "Stay in control", body: "You can change these at any time." },
];

const intro = (
  <div className="grid gap-5">
    <div>
      <h1 className="text-display leading-[1.05] font-extrabold tracking-[-0.035em]">
        Tell us what matters most.
      </h1>
      <p className="mt-3 text-[1.0625rem] text-muted">
        Set a few preferences so BuzzScout can find UK tech roles that fit.
      </p>
    </div>
    <TickList items={BENEFITS} className="max-lg:hidden" />
    <ScoutNote>
      Your answers are saved in this browser after each step.
    </ScoutNote>
  </div>
);

export const metadata: Metadata = {
  title: "Set up your search",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function OnboardingForPerson() {
  const user = await getUser();
  if (user && (await hasProfile(db, user.id))) redirect(SIGNED_IN_HOME_PATH);

  return <OnboardingSteps intro={intro} cvImport={cvImportOptions(false)} />;
}

export default function OnboardingPage() {
  return (
    <div className="site-content pb-8">
      <Suspense fallback={<p role="status">Loading the steps…</p>}>
        <OnboardingForPerson />
      </Suspense>
    </div>
  );
}
