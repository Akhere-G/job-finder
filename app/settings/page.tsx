import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";
import ProfileForm from "@/components/settings/ProfileForm";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export default function SettingsPage() {
  return (
    <SignedInPage path="/settings" title="Settings">
      <section aria-labelledby="profile-heading" className="mt-8 grid gap-4">
        <h2
          id="profile-heading"
          className="text-2xl leading-tight font-bold tracking-tight"
        >
          Profile
        </h2>
        <ProfileForm />
      </section>
    </SignedInPage>
  );
}
