import { describe, expect, it } from "vitest";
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
    [{}, { sort: "best", page: 1 }],
    [
      { sort: "newest", page: "3" },
      { sort: "newest", page: 3 },
    ],
    [
      { sort: "salary", page: ["2", "4"] },
      { sort: "salary", page: 2 },
    ],
    [
      { sort: "cheapest", page: "x" },
      { sort: "best", page: 1 },
    ],
    [{ page: "0" }, { sort: "best", page: 1 }],
    [{ page: "-2" }, { sort: "best", page: 1 }],
    [{ page: "2.5" }, { sort: "best", page: 1 }],
    [{ page: "6" }, { sort: "best", page: 5 }],
  ])("reads %j as %j", (query, view) => {
    expect(readResultView(query)).toEqual(view);
  });
});

describe("resultViewSchema", () => {
  it("rejects a page beyond the last one so the action never serves more than five pages", () => {
    expect(resultViewSchema.safeParse({ sort: "best", page: 6 }).success).toBe(
      false,
    );
  });
});

describe("resultsHref", () => {
  it("leaves out the default sort and first page", () => {
    expect(resultsHref(criteria, { sort: "best", page: 1 })).toBe(
      "/jobs?roles=Backend+Engineer&roleYears=&location=london&workMode=remote",
    );
  });

  it("round-trips criteria, sort and page through the URL", () => {
    const href = resultsHref(criteria, { sort: "salary", page: 3 });
    const query = new URLSearchParams(href.split("?")[1]);

    expect(readResultView(query)).toEqual({ sort: "salary", page: 3 });
    expect(parseSearchValues(readSearchValues(query)).data).toEqual(criteria);
  });
});
