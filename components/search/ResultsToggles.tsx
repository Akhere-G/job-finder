"use client";

import type { ReactNode } from "react";
import { cn } from "cn";
import { useResultsNavigation } from "@/components/search/ResultsNavigation";
import type { SearchCriteria } from "@/lib/search/criteria";
import {
  type ResultView,
  resultsHref,
  SEARCH_SORTS,
  type SearchSort,
} from "@/lib/search/result-view";

const SORT_LABELS = {
  best: "Best fit",
  newest: "Newest",
  salary: "Highest pay",
  closest: "Closest",
} satisfies Record<SearchSort, string>;

const SORTING_TITLE = "Re-sorting your results…";
const FILTERING_TITLE = "Updating your results…";

const TOGGLE_CLASS =
  "inline-flex min-h-11 cursor-pointer items-center rounded-full border border-divider bg-surface px-4 text-sm font-semibold hover:bg-primary-wash aria-pressed:border-primary-border aria-pressed:bg-primary-wash disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-surface";

function Toggle({
  pressed,
  href,
  loadingTitle,
  children,
}: {
  pressed: boolean;
  href: string;
  loadingTitle: string;
  children: ReactNode;
}) {
  const { pending, navigate } = useResultsNavigation();

  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={TOGGLE_CLASS}
      disabled={pending !== null}
      onClick={() => navigate(href, loadingTitle)}
    >
      {children}
    </button>
  );
}

export function ResultsToggles({
  criteria,
  view,
  personalised,
  className,
}: {
  criteria: SearchCriteria;
  view: ResultView;
  personalised: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div
        role="group"
        aria-label="Sort results"
        className="flex flex-wrap gap-2"
      >
        {SEARCH_SORTS.map((sort) => (
          <Toggle
            key={sort}
            pressed={view.sort === sort}
            href={resultsHref(criteria, { ...view, sort, page: 1 })}
            loadingTitle={SORTING_TITLE}
          >
            {SORT_LABELS[sort]}
          </Toggle>
        ))}
      </div>
      {personalised ? (
        <Toggle
          pressed={view.showAll}
          href={resultsHref(criteria, {
            ...view,
            showAll: !view.showAll,
            page: 1,
          })}
          loadingTitle={FILTERING_TITLE}
        >
          Show roles that might not be a fit
        </Toggle>
      ) : null}
    </div>
  );
}
