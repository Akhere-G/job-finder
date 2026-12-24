import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Account deleted",
  robots: { index: false, follow: false },
};

export default function AccountDeletedPage() {
  return (
    <div className="site-content max-w-120 py-8 sm:py-16">
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight">
        Your account has been deleted.
      </h1>
      <p className="text-muted">
        Your profile, searches and applications have been removed, and you have
        been signed out.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild className="border-(--primary-border) px-4">
          <Link href="/sign-in">Sign in</Link>
        </Button>
        <Button asChild variant="secondary" className="px-4">
          <Link href="/search">Search jobs</Link>
        </Button>
      </div>
    </div>
  );
}
