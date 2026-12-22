import type { Metadata } from "next";
import { Suspense } from "react";
import CompleteOnboardingForm from "@/components/onboarding/CompleteOnboardingForm";
import { requireUser } from "@/lib/auth/session";
import { ONBOARDING_COMPLETE_PATH } from "@/lib/domain/auth-redirect";

export const metadata: Metadata = {
  title: "Finish setting up",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function CompleteOnboardingForPerson() {
  await requireUser(ONBOARDING_COMPLETE_PATH);
  return <CompleteOnboardingForm />;
}

export default function CompleteOnboardingPage() {
  return (
    <div className="site-content max-w-168 py-8 sm:py-16">
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
        Finish setting up
      </h1>
      <p className="mb-7 text-muted">
        Your search answers are ready. Add a few details about your background,
        then we’ll find your first results.
      </p>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <CompleteOnboardingForPerson />
      </Suspense>
    </div>
  );
}
