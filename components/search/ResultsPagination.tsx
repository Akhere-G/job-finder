"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { useResultsNavigation } from "@/components/search/ResultsNavigation";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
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
  const { navigate } = useResultsNavigation();
  if (pageCount <= 1) return null;

  function pageLink(target: number) {
    const href = resultsHref(criteria, { ...view, page: target });
    return {
      href,
      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        navigate(href, `Loading page ${target}…`);
      },
    };
  }

  return (
    <PageCard className="sm:p-4.5">
      <nav
        aria-label="Result pages"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        {page > 1 ? (
          <Button asChild variant="secondary">
            <Link {...pageLink(page - 1)} prefetch={false} scroll={false}>
              Previous page
            </Link>
          </Button>
        ) : (
          <span />
        )}
        <p className="text-sm font-semibold">
          Page {page} of {pageCount}
        </p>
        {page < pageCount ? (
          <Button asChild variant="secondary">
            <Link {...pageLink(page + 1)} prefetch={false} scroll={false}>
              Next page
            </Link>
          </Button>
        ) : (
          <span />
        )}
      </nav>
    </PageCard>
  );
}
