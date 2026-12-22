import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import OnboardingSteps from "@/components/onboarding/OnboardingSteps";
import { db } from "@/db/client";
import { hasProfile } from "@/lib/accounts/has-profile";
import { getUser } from "@/lib/auth/session";

const SIGNED_IN_HOME_PATH = "/searches";

export const metadata: Metadata = {
  title: "Set up your search",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function OnboardingForPerson() {
  const user = await getUser();
  if (user && (await hasProfile(db, user.id))) redirect(SIGNED_IN_HOME_PATH);

  return <OnboardingSteps />;
}

export default function OnboardingPage() {
  return (
    <div className="site-content max-w-168 py-8 sm:py-16">
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
        Set up your search
      </h1>
      <p className="mb-7 text-muted">
        Answer four short questions. Only your search answers are saved in this
        browser until you create an account.
      </p>
      <Suspense fallback={<p role="status">Loading the steps…</p>}>
        <OnboardingForPerson />
      </Suspense>
    </div>
  );
}
