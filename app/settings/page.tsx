import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import SignedInPage from "@/components/SignedInPage";
import DeleteAccountSection from "@/components/settings/DeleteAccountSection";
import EmailDigestsSetting from "@/components/settings/EmailDigestsSetting";
import { BulletList } from "@/components/ui/bullet-list";
import { PageCard } from "@/components/ui/page-card";
import { db } from "@/db/client";
import { readDigestSettings } from "@/lib/accounts/digest-settings";
import { hasPassword } from "@/lib/accounts/has-password";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

const YOUR_DATA = [
  "Only you can see your profile and applications.",
  "Run results are kept for 90 days.",
];

const sectionHeading =
  "text-section leading-tight font-extrabold tracking-[-0.02em]";

function SettingsSection({
  id,
  heading,
  intro,
  children,
}: {
  id: string;
  heading: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid gap-4">
      <div>
        <h2 id={id} className={sectionHeading}>
          {heading}
        </h2>
        <p className="mt-1 text-muted [overflow-wrap:anywhere]">{intro}</p>
      </div>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  return (
    <SignedInPage path="/settings" title="Settings">
      {async (user) => {
        const digests = await readDigestSettings(db, user.id);
        return (
          <PageCard className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
            <div className="grid min-w-0 gap-9">
              <SettingsSection
                id="profile-heading"
                heading="Profile"
                intro="Your target roles, pay, home town, experience and projects live on your profile."
              >
                <Link
                  href="/profile"
                  className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                >
                  Edit your profile
                </Link>
              </SettingsSection>
              <SettingsSection
                id="email-heading"
                heading="Email"
                intro={user.email}
              >
                <EmailDigestsSetting
                  initialEnabled={digests.emailDigestsEnabled}
                  emailVerified={digests.emailVerified}
                />
              </SettingsSection>
              <DeleteAccountSection
                hasPassword={await hasPassword(db, user.id)}
              />
            </div>
            <aside
              aria-labelledby="your-data-heading"
              className="lg:border-l lg:border-divider lg:pl-8"
            >
              <h2 id="your-data-heading" className={`mb-3 ${sectionHeading}`}>
                Your data
              </h2>
              <BulletList items={YOUR_DATA} />
              <Link
                href="/privacy"
                className="mt-3 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
              >
                Read the privacy notice
              </Link>
            </aside>
          </PageCard>
        );
      }}
    </SignedInPage>
  );
}
