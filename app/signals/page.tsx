import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";
import EmailDigestsSetting from "@/components/settings/EmailDigestsSetting";
import SignalsView from "@/components/signals/SignalsView";
import { db } from "@/db/client";
import { readDigestSettings } from "@/lib/accounts/digest-settings";
import { loadSignals } from "@/lib/signals/signals";

export const metadata: Metadata = {
  title: "Signals",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function SignalsPage() {
  return (
    <SignedInPage
      path="/signals"
      title="Signals"
      lede="New matches from your active saved searches."
    >
      {async (user) => {
        const [signals, digests] = await Promise.all([
          loadSignals(db, user.id),
          readDigestSettings(db, user.id),
        ]);
        return (
          <SignalsView
            searches={signals.map((search) => ({
              ...search,
              completedAt: search.completedAt?.toISOString() ?? null,
            }))}
            digestSetting={
              <EmailDigestsSetting
                initialEnabled={digests.emailDigestsEnabled}
                emailVerified={digests.emailVerified}
              />
            }
          />
        );
      }}
    </SignedInPage>
  );
}
