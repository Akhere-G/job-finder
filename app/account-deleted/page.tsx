import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = {
  title: "Account deleted",
  robots: { index: false, follow: false },
};

export default function AccountDeletedPage() {
  return (
    <div className="site-content py-10 sm:py-14">
      <EmptyState
        headingLevel={1}
        title="Your account has been deleted."
        actions={
          <Button asChild>
            <Link href="/">Back to BuzzScout</Link>
          </Button>
        }
      >
        <p className="text-muted">
          Everything linked to it is gone, and you have been signed out. Thanks
          for trying BuzzScout.
        </p>
      </EmptyState>
    </div>
  );
}
