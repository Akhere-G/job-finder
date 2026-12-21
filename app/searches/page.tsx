import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";

export const metadata: Metadata = {
  title: "Searches",
  robots: { index: false, follow: false },
};

export default function SearchesPage() {
  return <SignedInPage path="/searches" title="Searches" requiresProfile />;
}
