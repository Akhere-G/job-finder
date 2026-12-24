import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DescriptionList } from "@/components/ui/description-list";
import type { SearchCriteria } from "@/lib/search/criteria";
import { searchHref } from "@/lib/search/search-query";
import { describeCriteria } from "@/lib/searches/criteria-summary";

export function YourSearch({
  criteria,
  saveAction,
  headingId = "your-search-heading",
}: {
  criteria: SearchCriteria;
  saveAction: ReactNode;
  headingId?: string;
}) {
  return (
    <section aria-labelledby={headingId}>
      <h2
        id={headingId}
        className="text-section leading-tight font-extrabold tracking-[-0.02em]"
      >
        Your search
      </h2>
      <p className="mt-1 mb-3.5 text-muted">What you asked for.</p>
      <DescriptionList items={describeCriteria(criteria)} />
      <div className="mt-2">
        <Button asChild variant="secondary" size="sm">
          <Link href={searchHref("/search", criteria)}>Edit search</Link>
        </Button>
      </div>
      {saveAction ? (
        <div className="mt-4 border-t border-divider pt-3.5">{saveAction}</div>
      ) : null}
    </section>
  );
}
