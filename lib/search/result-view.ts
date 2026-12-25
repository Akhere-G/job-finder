import * as z from "zod";
import { SEARCH_MAX_PAGES } from "@/lib/config/parse-config";
import { MAX_LIMIT, type SearchCriteria } from "./criteria";
import { searchHref } from "./search-query";

export const SEARCH_PAGE_SIZE = MAX_LIMIT;
export const SEARCH_SORTS = ["best", "newest", "salary", "closest"] as const;
const SHOW_ALL_PARAM = "fit";
const SHOW_ALL_VALUE = "all";

export const resultViewSchema = z.strictObject({
  sort: z.enum(SEARCH_SORTS),
  page: z.number().int().min(1).max(SEARCH_MAX_PAGES),
  showAll: z.boolean(),
});

export type SearchSort = (typeof SEARCH_SORTS)[number];
export type ResultView = z.infer<typeof resultViewSchema>;

export const DEFAULT_RESULT_VIEW: ResultView = {
  sort: "best",
  page: 1,
  showAll: false,
};

type ViewQuery = Record<string, string | string[] | undefined>;

function firstValue(query: ViewQuery | URLSearchParams, key: string) {
  if (query instanceof URLSearchParams) return query.get(key) ?? undefined;
  const value = query[key];
  return Array.isArray(value) ? value[0] : value;
}

function readSort(value: string | undefined): SearchSort {
  const sort = z.enum(SEARCH_SORTS).safeParse(value);
  return sort.success ? sort.data : DEFAULT_RESULT_VIEW.sort;
}

function readPage(value: string | undefined): number {
  if (!value || !/^\d+$/.test(value)) return DEFAULT_RESULT_VIEW.page;
  const page = Number(value);
  if (page < 1) return DEFAULT_RESULT_VIEW.page;
  return Math.min(page, SEARCH_MAX_PAGES);
}

export function readResultView(query: ViewQuery | URLSearchParams): ResultView {
  return {
    sort: readSort(firstValue(query, "sort")),
    page: readPage(firstValue(query, "page")),
    showAll: firstValue(query, SHOW_ALL_PARAM) === SHOW_ALL_VALUE,
  };
}

export function viewParams(view: ResultView): [string, string][] {
  const params: [string, string][] = [];
  if (view.showAll) params.push([SHOW_ALL_PARAM, SHOW_ALL_VALUE]);
  if (view.sort !== DEFAULT_RESULT_VIEW.sort) params.push(["sort", view.sort]);
  if (view.page > DEFAULT_RESULT_VIEW.page) {
    params.push(["page", String(view.page)]);
  }
  return params;
}

export function resultsHref(criteria: SearchCriteria, view: ResultView) {
  const [path, query] = searchHref("/search", criteria).split("?");
  const params = new URLSearchParams(query);
  for (const [name, value] of viewParams(view)) params.set(name, value);
  return `${path}?${params}`;
}
