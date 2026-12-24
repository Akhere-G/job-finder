"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { SearchCriteria } from "@/lib/search/criteria";
import {
  type ResultView,
  resultsHref,
  SEARCH_SORTS,
  type SearchSort,
} from "@/lib/search/result-view";
import { searchHref } from "@/lib/search/search-query";

const sortLabels = {
  best: "Best match",
  newest: "Newest first seen",
  salary: "Highest salary",
} satisfies Record<SearchSort, string>;

function isSort(value: string): value is SearchSort {
  return SEARCH_SORTS.some((sort) => sort === value);
}

const subscribe = () => () => {};

export function SortResultsForm({
  criteria,
  view,
}: {
  criteria: SearchCriteria;
  view: ResultView;
}) {
  const router = useRouter();
  const scripted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const criteriaFields = [
    ...new URLSearchParams(searchHref("/jobs", criteria).split("?")[1]),
  ];

  return (
    <form
      method="get"
      action="/jobs"
      className="flex flex-wrap items-center gap-x-3 gap-y-2"
    >
      {criteriaFields.map(([name, value], index) => (
        <input
          key={`${name}-${index}`}
          type="hidden"
          name={name}
          value={value}
        />
      ))}
      <Label htmlFor="results-sort">Sort by</Label>
      <NativeSelect
        id="results-sort"
        name="sort"
        defaultValue={view.sort}
        onChange={(event) => {
          const sort = event.currentTarget.value;
          if (!isSort(sort)) return;
          router.push(resultsHref(criteria, { sort, page: 1 }), {
            scroll: false,
          });
        }}
      >
        {SEARCH_SORTS.map((sort) => (
          <NativeSelectOption key={sort} value={sort}>
            {sortLabels[sort]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {!scripted && (
        <Button type="submit" variant="secondary">
          Sort
        </Button>
      )}
    </form>
  );
}
