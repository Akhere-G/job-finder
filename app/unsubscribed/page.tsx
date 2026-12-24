import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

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
      <EmptyState
        headingLevel={1}
        title="This unsubscribe link isn’t valid."
        actions={
          <Button asChild>
            <Link href="/sign-in">Sign in</Link>
          </Button>
        }
      >
        <p className="text-muted">
          Nothing was changed. Sign in to change your email settings.
        </p>
      </EmptyState>
    );
  }
  return (
    <EmptyState
      headingLevel={1}
      title="You’ve turned off emails for this search."
      actions={
        <Button asChild>
          <Link href="/searches">Manage saved searches</Link>
        </Button>
      }
    >
      <p className="text-muted">
        Other searches are unchanged. New matches still appear in Signals.
      </p>
    </EmptyState>
  );
}

export default function UnsubscribedPage(props: PageProps<"/unsubscribed">) {
  return (
    <div className="site-content py-10 sm:py-14">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <UnsubscribedMessage {...props} />
      </Suspense>
    </div>
  );
}
