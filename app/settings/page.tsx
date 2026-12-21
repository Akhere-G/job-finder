import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export default function SettingsPage() {
  return <SignedInPage path="/settings" title="Settings" />;
}
