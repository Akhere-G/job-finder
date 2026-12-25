import { describe, expect, it } from "vitest";
import { SEARCH_MAX_PAGES } from "@/lib/config/parse-config";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import {
  readResultView,
  resultsHref,
  resultViewSchema,
} from "@/lib/search/result-view";
import { parseSearchValues, readSearchValues } from "@/lib/search/search-query";

const criteria = searchCriteriaSchema.parse({
  roles: [{ title: "Backend Engineer" }],
  location: "london",
  workMode: "remote",
});

describe("readResultView", () => {
  it.each([
    [{}, { sort: "best", page: 1, showAll: false }],
    [
      { sort: "newest", page: "3" },
      { sort: "newest", page: 3, showAll: false },
    ],
    [
      { sort: "salary", page: ["2", "4"] },
      { sort: "salary", page: 2, showAll: false },
    ],
    [
      { sort: "closest", fit: "all" },
      { sort: "closest", page: 1, showAll: true },
    ],
    [
      { sort: "cheapest", page: "x", fit: "some" },
      { sort: "best", page: 1, showAll: false },
    ],
    [{ page: "0" }, { sort: "best", page: 1, showAll: false }],
    [{ page: "-2" }, { sort: "best", page: 1, showAll: false }],
    [{ page: "2.5" }, { sort: "best", page: 1, showAll: false }],
    [
      { page: String(SEARCH_MAX_PAGES + 1) },
      { sort: "best", page: SEARCH_MAX_PAGES, showAll: false },
    ],
  ])("reads %j as %j", (query, view) => {
    expect(readResultView(query)).toEqual(view);
  });
});

describe("resultViewSchema", () => {
  it("rejects a page beyond the last one", () => {
    expect(
      resultViewSchema.safeParse({
        sort: "best",
        page: SEARCH_MAX_PAGES + 1,
        showAll: false,
      }).success,
    ).toBe(false);
  });
});

describe("resultsHref", () => {
  it("links to the search page and leaves out the defaults", () => {
    expect(
      resultsHref(criteria, { sort: "best", page: 1, showAll: false }),
    ).toBe("/search?roles=Backend+Engineer&location=london&workMode=remote");
  });

  it("round-trips criteria, sort, page and the fit toggle through the URL", () => {
    const view = { sort: "closest", page: 3, showAll: true } as const;
    const href = resultsHref(criteria, view);
    const query = new URLSearchParams(href.split("?")[1]);

    expect(readResultView(query)).toEqual(view);
    expect(parseSearchValues(readSearchValues(query)).data).toEqual(criteria);
  });
});
