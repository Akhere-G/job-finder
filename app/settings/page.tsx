import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";
import DeleteAccountSection from "@/components/settings/DeleteAccountSection";
import EmailDigestsSetting from "@/components/settings/EmailDigestsSetting";
import ProfileForm from "@/components/settings/ProfileForm";
import { db } from "@/db/client";
import { readDigestSettings } from "@/lib/accounts/digest-settings";
import { hasPassword } from "@/lib/accounts/has-password";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export default function SettingsPage() {
  return (
    <SignedInPage path="/settings" title="Settings">
      {async (user) => {
        const digests = await readDigestSettings(db, user.id);
        return (
          <>
            <section
              aria-labelledby="profile-heading"
              className="mt-8 grid gap-4"
            >
              <h2
                id="profile-heading"
                className="text-2xl leading-tight font-bold tracking-tight"
              >
                Profile
              </h2>
              <ProfileForm />
            </section>
            <section
              aria-labelledby="email-heading"
              className="mt-12 grid gap-4 border-t border-divider pt-8"
            >
              <h2
                id="email-heading"
                className="text-2xl leading-tight font-bold tracking-tight"
              >
                Email
              </h2>
              <EmailDigestsSetting
                initialEnabled={digests.emailDigestsEnabled}
                emailVerified={digests.emailVerified}
              />
            </section>
            <div className="mt-12 border-t border-divider pt-8">
              <DeleteAccountSection
                hasPassword={await hasPassword(db, user.id)}
              />
            </div>
          </>
        );
      }}
    </SignedInPage>
  );
}
