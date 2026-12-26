import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { StateBlock } from "@/components/ui/state-block";

export const metadata: Metadata = {
  title: "Account deleted",
  robots: { index: false, follow: false },
};

export default function AccountDeletedPage() {
  return (
    <div className="site-content py-10 sm:py-14">
      <PageCard padded={false}>
        <StateBlock
          mood="rest"
          headingLevel={1}
          title="Your account has been deleted."
          actions={
            <Button asChild>
              <Link href="/">Back to BuzzScout</Link>
            </Button>
          }
        >
          Everything linked to it is gone, and you have been signed out. Thanks
          for trying BuzzScout.
        </StateBlock>
      </PageCard>
    </div>
  );
}
