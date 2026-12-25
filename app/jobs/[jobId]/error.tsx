"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { StateBlock } from "@/components/ui/state-block";

export default function JobDetailError({ retry }: { retry: () => void }) {
  return (
    <div className="site-content pt-6 pb-8">
      <PageCard padded={false}>
        <StateBlock
          title="We couldn't load this job"
          mood="worried"
          headingLevel={1}
          role="alert"
          actions={
            <>
              <Button type="button" onClick={retry}>
                Try again
              </Button>
              <Button asChild variant="quiet">
                <Link href="/search">Back to results</Link>
              </Button>
            </>
          }
        >
          Something went wrong on our side. Try again, or go back to your
          results.
        </StateBlock>
      </PageCard>
    </div>
  );
}
