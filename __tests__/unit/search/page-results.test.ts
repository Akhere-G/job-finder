import { describe, expect, it } from "vitest";
import { SEARCH_MAX_PAGES } from "@/lib/config/parse-config";
import { pageResults } from "@/lib/search/page-results";
import { DEFAULT_RESULT_VIEW } from "@/lib/search/result-view";
import { jobFixture } from "./search-test-fixtures";

function candidate(
  id: string,
  score: number,
  { hidden = false, distanceMiles = null as number | null } = {},
) {
  return {
    job: jobFixture({ id }),
    rank: { score },
    distanceMiles,
    hidden,
    result: id,
  };
}

function many(count: number) {
  const items = [];
  for (let index = 0; index < count; index += 1) {
    items.push(candidate(String(index).padStart(3, "0"), 100 - index));
  }
  return items;
}

describe("pageResults", () => {
  it("returns one page of 20 with the page count", () => {
    const paged = pageResults(
      many(45),
      { ...DEFAULT_RESULT_VIEW, page: 2 },
      {},
    );

    expect(paged.results).toHaveLength(20);
    expect(paged.results[0]).toBe("020");
    expect(paged).toMatchObject({ page: 2, pageCount: 3, totalCount: 45 });
  });

  it("moves a page past the end back to the last page", () => {
    const paged = pageResults(
      many(45),
      { ...DEFAULT_RESULT_VIEW, page: 9 },
      {},
    );

    expect(paged.page).toBe(3);
    expect(paged.results).toEqual(["040", "041", "042", "043", "044"]);
  });

  it("caps the page count at the maximum number of pages", () => {
    const paged = pageResults(
      many(20 * SEARCH_MAX_PAGES + 5),
      DEFAULT_RESULT_VIEW,
      {},
    );

    expect(paged.pageCount).toBe(SEARCH_MAX_PAGES);
  });

  it("reports one empty page when nothing matches", () => {
    expect(pageResults([], DEFAULT_RESULT_VIEW, {})).toEqual({
      results: [],
      page: 1,
      pageCount: 1,
      totalCount: 0,
      hiddenCount: 0,
    });
  });

  it("hides roles that might not be a fit unless asked to show them", () => {
    const items = [
      candidate("fit", 50),
      candidate("not-a-fit", 90, { hidden: true }),
    ];

    expect(pageResults(items, DEFAULT_RESULT_VIEW, {})).toMatchObject({
      results: ["fit"],
      totalCount: 1,
      hiddenCount: 1,
    });
    expect(
      pageResults(items, { ...DEFAULT_RESULT_VIEW, showAll: true }, {}),
    ).toMatchObject({
      results: ["not-a-fit", "fit"],
      totalCount: 2,
      hiddenCount: 0,
    });
  });

  it("sorts closest by distance", () => {
    const items = [
      candidate("far", 90, { distanceMiles: 80 }),
      candidate("near", 10, { distanceMiles: 3 }),
    ];

    expect(
      pageResults(items, { ...DEFAULT_RESULT_VIEW, sort: "closest" }, {})
        .results,
    ).toEqual(["near", "far"]);
  });
});
