import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { SearchCriteria } from "@/lib/search/criteria";
import { type ResultView, resultsHref } from "@/lib/search/result-view";

export function ResultsPagination({
  criteria,
  view,
  page,
  pageCount,
}: {
  criteria: SearchCriteria;
  view: ResultView;
  page: number;
  pageCount: number;
}) {
  if (pageCount <= 1) return null;

  return (
    <nav
      aria-label="Result pages"
      className="flex flex-wrap items-center justify-between gap-3"
    >
      {page > 1 ? (
        <Button asChild variant="secondary">
          <Link
            href={resultsHref(criteria, { ...view, page: page - 1 })}
            prefetch={false}
            scroll={false}
          >
            Previous page
          </Link>
        </Button>
      ) : (
        <span />
      )}
      <p className="text-sm text-muted">
        Page {page} of {pageCount}
      </p>
      {page < pageCount ? (
        <Button asChild variant="secondary">
          <Link
            href={resultsHref(criteria, { ...view, page: page + 1 })}
            prefetch={false}
            scroll={false}
          >
            Next page
          </Link>
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}
