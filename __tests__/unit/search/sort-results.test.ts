import { describe, expect, it } from "vitest";
import { sortRankedJobs } from "@/lib/search/sort-results";
import { jobFixture } from "./search-test-fixtures";

type Job = ReturnType<typeof jobFixture>;

function ranked(id: string, score: number, overrides: Partial<Job> = {}) {
  return {
    job: jobFixture({ id, ...overrides }),
    rank: { score, fitSummary: "", reasons: [], missingInformation: [] },
  };
}

const EARLY = new Date("2026-12-01T09:00:00.000Z");
const LATE = new Date("2026-12-05T09:00:00.000Z");
const GBP_YEAR = { salaryCurrency: "GBP", salaryPeriod: "year" } as const;

function idsOf(items: readonly { job: { id: string } }[]) {
  return items.map(({ job }) => job.id);
}

describe("sortRankedJobs", () => {
  const items = [
    ranked("a", 50, { firstSeenAt: LATE }),
    ranked("b", 90, { firstSeenAt: EARLY }),
    ranked("c", 90, { firstSeenAt: LATE }),
    ranked("d", 70, { firstSeenAt: LATE }),
  ];

  it("orders best match by score, then newest, then ID", () => {
    expect(idsOf(sortRankedJobs(items, "best", {}))).toEqual([
      "c",
      "b",
      "d",
      "a",
    ]);
  });

  it("orders newest first seen, then by ID", () => {
    expect(idsOf(sortRankedJobs(items, "newest", {}))).toEqual([
      "a",
      "c",
      "d",
      "b",
    ]);
  });

  it("orders comparable salaries highest first and puts the rest last in best-match order", () => {
    const salaries = [
      ranked("no-salary", 99, { salaryMin: null, salaryMax: null }),
      ranked("min-only", 10, {
        ...GBP_YEAR,
        salaryMin: 70_000,
        salaryMax: null,
      }),
      ranked("range", 20, {
        ...GBP_YEAR,
        salaryMin: 50_000,
        salaryMax: 80_000,
      }),
      ranked("daily", 98, {
        salaryCurrency: "GBP",
        salaryPeriod: "day",
        salaryMin: 600,
        salaryMax: 700,
      }),
      ranked("euros", 97, {
        salaryCurrency: "EUR",
        salaryPeriod: "year",
        salaryMin: 90_000,
        salaryMax: 95_000,
      }),
      ranked("same-max", 30, {
        ...GBP_YEAR,
        salaryMin: 60_000,
        salaryMax: 80_000,
      }),
    ];

    expect(idsOf(sortRankedJobs(salaries, "salary", {}))).toEqual([
      "same-max",
      "range",
      "min-only",
      "no-salary",
      "daily",
      "euros",
    ]);
    expect(
      idsOf(
        sortRankedJobs(salaries, "salary", {
          salaryCurrency: "GBP",
          salaryPeriod: "day",
        }),
      ).slice(0, 2),
    ).toEqual(["daily", "no-salary"]);
  });

  it("orders closest by distance with unknown distances last in best-match order", () => {
    const places = [
      { ...ranked("far", 90), distanceMiles: 120 },
      { ...ranked("unknown-high", 99), distanceMiles: null },
      { ...ranked("near", 10), distanceMiles: 5 },
      { ...ranked("remote", 50), distanceMiles: 0 },
      { ...ranked("unknown-low", 20), distanceMiles: null },
      { ...ranked("near-better", 80), distanceMiles: 5 },
    ];

    expect(idsOf(sortRankedJobs(places, "closest", {}))).toEqual([
      "remote",
      "near-better",
      "near",
      "far",
      "unknown-high",
      "unknown-low",
    ]);
  });
});
