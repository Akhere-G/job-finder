import Link from "next/link";
import type { ReactNode } from "react";
import { RefineResultsForm } from "@/components/search/RefineResultsForm";
import { Button } from "@/components/ui/button";
import { DescriptionList } from "@/components/ui/description-list";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { ResultView } from "@/lib/search/result-view";
import { searchHref } from "@/lib/search/search-query";
import { describeCriteria } from "@/lib/searches/criteria-summary";

export function YourSearch({
  criteria,
  view,
  saveAction,
  headingId = "your-search-heading",
  refineId = "refine",
}: {
  criteria: SearchCriteria;
  view: ResultView;
  saveAction: ReactNode;
  headingId?: string;
  refineId?: string;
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
      <div className="mt-4 border-t border-divider pt-3.5">
        <RefineResultsForm
          criteria={criteria}
          view={view}
          idPrefix={refineId}
        />
      </div>
      <div className="mt-4">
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
