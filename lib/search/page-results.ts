import { SEARCH_MAX_PAGES } from "@/lib/config/parse-config";
import { SEARCH_PAGE_SIZE, type ResultView } from "./result-view";
import {
  type SalaryBasis,
  type SortableItem,
  sortRankedJobs,
} from "./sort-results";

type PageableItem<Result> = SortableItem & {
  hidden: boolean;
  result: Result;
};

export type PagedResults<Result> = {
  results: Result[];
  page: number;
  pageCount: number;
  totalCount: number;
  hiddenCount: number;
};

function countPages(total: number): number {
  const pages = Math.ceil(total / SEARCH_PAGE_SIZE);
  return Math.min(Math.max(pages, 1), SEARCH_MAX_PAGES);
}

export function pageResults<Item extends PageableItem<unknown>>(
  items: readonly Item[],
  view: ResultView,
  basis: SalaryBasis,
): PagedResults<Item["result"]> {
  const shown: Item[] = [];
  let hiddenCount = 0;
  for (const item of items) {
    if (item.hidden && !view.showAll) {
      hiddenCount += 1;
      continue;
    }
    shown.push(item);
  }
  const sorted = sortRankedJobs(shown, view.sort, basis);
  const pageCount = countPages(sorted.length);
  const page = Math.min(view.page, pageCount);
  const start = (page - 1) * SEARCH_PAGE_SIZE;
  const results: Item["result"][] = [];
  for (const item of sorted.slice(start, start + SEARCH_PAGE_SIZE)) {
    results.push(item.result);
  }
  return { results, page, pageCount, totalCount: sorted.length, hiddenCount };
}
