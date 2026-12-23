import { describe, expect, it } from "vitest";
import {
  ndcgAtK,
  precisionAtK,
  recallAtK,
} from "@/lib/evaluation/ranking-metrics";

const RELEVANCE = new Map([
  ["a", 2],
  ["b", 0],
  ["c", 1],
  ["e", 1],
]);

describe("precisionAtK", () => {
  it("is the share of the top k results that are labelled relevant", () => {
    expect(precisionAtK(["a", "b", "c", "d"], RELEVANCE, 4)).toBe(0.5);
    expect(precisionAtK(["a", "b", "c", "d"], RELEVANCE, 2)).toBe(0.5);
    expect(precisionAtK(["a", "b", "c", "d"], RELEVANCE, 1)).toBe(1);
  });

  it("counts unlabelled results as not relevant", () => {
    expect(precisionAtK(["x", "y", "a"], RELEVANCE, 3)).toBeCloseTo(1 / 3);
  });

  it("divides by k when fewer than k results were returned", () => {
    expect(precisionAtK(["a", "c"], RELEVANCE, 10)).toBe(0.2);
  });

  it("is 0 for no results", () => {
    expect(precisionAtK([], RELEVANCE, 10)).toBe(0);
  });
});

describe("recallAtK", () => {
  it("is the share of all relevant labelled jobs found in the top k", () => {
    expect(recallAtK(["a", "b", "c", "d"], RELEVANCE, 4)).toBeCloseTo(2 / 3);
    expect(recallAtK(["a", "b", "c", "d"], RELEVANCE, 1)).toBeCloseTo(1 / 3);
  });

  it("is 1 when every relevant job is in the top k", () => {
    expect(recallAtK(["e", "x", "c", "a"], RELEVANCE, 4)).toBe(1);
  });

  it("is 0 for no results and when nothing is labelled relevant", () => {
    expect(recallAtK([], RELEVANCE, 10)).toBe(0);
    expect(recallAtK(["a"], new Map([["a", 0]]), 10)).toBe(0);
  });
});

describe("ndcgAtK", () => {
  it("is 1 when results are in the ideal order", () => {
    expect(ndcgAtK(["a", "c", "e"], RELEVANCE, 3)).toBeCloseTo(1);
  });

  it("discounts a strong match ranked below a weaker one", () => {
    const relevance = new Map([
      ["a", 2],
      ["b", 1],
      ["c", 0],
    ]);
    const discounted = 1 + 3 / Math.log2(3);
    const ideal = 3 + 1 / Math.log2(3);

    expect(ndcgAtK(["b", "a", "c"], relevance, 3)).toBeCloseTo(
      discounted / ideal,
    );
  });

  it("builds the ideal ranking from labelled jobs that were not returned", () => {
    const relevance = new Map([
      ["a", 1],
      ["b", 2],
    ]);

    expect(ndcgAtK(["a"], relevance, 1)).toBeCloseTo(1 / 3);
    expect(ndcgAtK(["a"], relevance, 10)).toBeCloseTo(
      1 / (3 + 1 / Math.log2(3)),
    );
  });

  it("treats unlabelled results as gain 0", () => {
    expect(ndcgAtK(["x", "c"], new Map([["c", 1]]), 2)).toBeCloseTo(
      1 / Math.log2(3),
    );
  });

  it("is 0 for no results and when no labelled job is relevant", () => {
    expect(ndcgAtK([], RELEVANCE, 10)).toBe(0);
    expect(ndcgAtK(["a", "b"], new Map([["a", 0]]), 10)).toBe(0);
  });
});
