import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";
import SignalsView from "@/components/signals/SignalsView";
import { db } from "@/db/client";
import { loadSignals } from "@/lib/signals/signals";

export const metadata: Metadata = {
  title: "Signals",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function SignalsPage() {
  return (
    <SignedInPage path="/signals" title="Signals">
      {async (user) => {
        const signals = await loadSignals(db, user.id);
        return (
          <SignalsView
            searches={signals.map((search) => ({
              ...search,
              completedAt: search.completedAt?.toISOString() ?? null,
            }))}
          />
        );
      }}
    </SignedInPage>
  );
}
