import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";

export const metadata: Metadata = {
  title: "Applications",
  robots: { index: false, follow: false },
};

export default function ApplicationsPage() {
  return <SignedInPage path="/applications" title="Applications" />;
}
