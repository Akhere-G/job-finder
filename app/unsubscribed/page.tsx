import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Email alerts",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function UnsubscribedMessage({
  searchParams,
}: PageProps<"/unsubscribed">) {
  const { error } = await searchParams;
  if (error !== undefined) {
    return (
      <>
        <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight">
          This link did not work.
        </h1>
        <p className="text-muted">
          Nothing was changed. You can turn off email alerts for any search on
          its page, or turn off all email digests in Settings.
        </p>
      </>
    );
  }
  return (
    <>
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight">
        Email alerts are off for this search.
      </h1>
      <p className="text-muted">
        You will get no more digest emails for it. Your other searches are not
        changed, and you can turn alerts back on from the search&apos;s page.
      </p>
    </>
  );
}

export default function UnsubscribedPage(props: PageProps<"/unsubscribed">) {
  return (
    <div className="site-content max-w-120 py-8 sm:py-16">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <UnsubscribedMessage {...props} />
      </Suspense>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild className="border-(--primary-border) px-4">
          <Link href="/searches">Your searches</Link>
        </Button>
        <Button asChild variant="secondary" className="px-4">
          <Link href="/settings">Settings</Link>
        </Button>
      </div>
    </div>
  );
}
