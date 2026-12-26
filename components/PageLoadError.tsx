"use client";

import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { PageHero } from "@/components/ui/page-hero";
import { StateBlock } from "@/components/ui/state-block";

export default function PageLoadError({
  pageTitle,
  title,
  retry,
}: {
  pageTitle: string;
  title: string;
  retry: () => void;
}) {
  return (
    <div className="site-content pb-8">
      <PageHero title={pageTitle} />
      <PageCard padded={false}>
        <StateBlock
          mood="worried"
          role="alert"
          title={title}
          actions={
            <Button type="button" onClick={retry}>
              Try again
            </Button>
          }
        >
          Something went wrong on our side. Your details are safe. Try again in
          a moment.
        </StateBlock>
      </PageCard>
    </div>
  );
}
