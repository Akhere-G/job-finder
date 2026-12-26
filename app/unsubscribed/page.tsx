import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { StateBlock } from "@/components/ui/state-block";

const LOADING_ROWS = 2;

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
      <StateBlock
        mood="worried"
        headingLevel={1}
        title="This unsubscribe link isn’t valid."
        actions={
          <Button asChild>
            <Link href="/sign-in">Sign in</Link>
          </Button>
        }
      >
        Nothing was changed. Sign in to change your email settings.
      </StateBlock>
    );
  }
  return (
    <StateBlock
      mood="rest"
      headingLevel={1}
      title="You’ve turned off the daily email."
      actions={
        <Button asChild>
          <Link href="/settings">Email settings</Link>
        </Button>
      }
    >
      Your daily matches still appear on Jobs.
    </StateBlock>
  );
}

export default function UnsubscribedPage(props: PageProps<"/unsubscribed">) {
  return (
    <div className="site-content py-10 sm:py-14">
      <PageCard padded={false}>
        <Suspense
          fallback={<SkeletonRows rows={LOADING_ROWS} label="Loading" />}
        >
          <UnsubscribedMessage {...props} />
        </Suspense>
      </PageCard>
    </div>
  );
}
