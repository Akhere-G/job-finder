import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHero } from "@/components/ui/page-hero";
import CompleteOnboardingForm from "@/components/onboarding/CompleteOnboardingForm";
import { requireUser } from "@/lib/auth/session";
import { ONBOARDING_COMPLETE_PATH } from "@/lib/domain/auth-redirect";

export const metadata: Metadata = {
  title: "Almost there",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function CompleteOnboardingForPerson() {
  await requireUser(ONBOARDING_COMPLETE_PATH);
  return <CompleteOnboardingForm />;
}

export default function CompleteOnboardingPage() {
  return (
    <div className="site-content max-w-184 pb-8">
      <PageHero
        title="Almost there"
        lede="Check your career details. We’ll create your first saved search and start matching."
      />
      <Suspense fallback={<p role="status">Loading…</p>}>
        <CompleteOnboardingForPerson />
      </Suspense>
    </div>
  );
}
