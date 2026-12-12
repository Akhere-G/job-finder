import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy",
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <div className="site-content py-12">
      <h1 className="text-4xl font-bold tracking-tight">Privacy</h1>
      <p className="text-muted mt-4">
        The BuzzScout privacy notice is being prepared.
      </p>
    </div>
  );
}
