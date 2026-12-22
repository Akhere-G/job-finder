import { describe, expect, it } from "vitest";
import { selectTopMatches } from "@/lib/matching/select-top-matches";

const DAY_MS = 24 * 60 * 60 * 1000;
const BASE_TIME = new Date("2026-12-01T09:00:00.000Z").getTime();

type RankedEntry = Parameters<typeof selectTopMatches>[0][number];

function entry(id: string, score: number, daysAfterBase = 0): RankedEntry {
  return {
    job: { id, firstSeenAt: new Date(BASE_TIME + daysAfterBase * DAY_MS) },
    rank: {
      score,
      fitSummary: `Fit ${id}`,
      reasons: [`Reason ${id}`],
      missingInformation: [`Missing ${id}`],
    },
  };
}

function idsOf(selected: ReturnType<typeof selectTopMatches>): string[] {
  return selected.map((match) => match.job.id);
}

describe("selectTopMatches", () => {
  it("keeps only the requested number of best-scoring jobs", () => {
    const ranked = [
      entry("a", 10),
      entry("b", 90),
      entry("c", 50),
      entry("d", 70),
    ];

    const selected = selectTopMatches(ranked, 2);

    expect(idsOf(selected)).toEqual(["b", "d"]);
  });

  it("numbers the kept jobs from 1 in rank order", () => {
    const ranked = [entry("a", 10), entry("b", 90), entry("c", 50)];

    const selected = selectTopMatches(ranked, 20);

    expect(selected.map((match) => match.rank)).toEqual([1, 2, 3]);
    expect(idsOf(selected)).toEqual(["b", "c", "a"]);
  });

  it("returns every job when there are fewer than the limit", () => {
    const selected = selectTopMatches([entry("a", 10), entry("b", 20)], 20);

    expect(selected).toHaveLength(2);
  });

  it("returns nothing when there are no ranked jobs", () => {
    expect(selectTopMatches([], 20)).toEqual([]);
  });

  it("prefers the job first seen more recently when scores tie", () => {
    const ranked = [
      entry("old", 60, 0),
      entry("new", 60, 5),
      entry("mid", 60, 2),
    ];

    expect(idsOf(selectTopMatches(ranked, 3))).toEqual(["new", "mid", "old"]);
  });

  it("orders by job id when score and first seen time both tie", () => {
    const ranked = [entry("c", 60, 1), entry("a", 60, 1), entry("b", 60, 1)];

    expect(idsOf(selectTopMatches(ranked, 3))).toEqual(["a", "b", "c"]);
  });

  it("applies the tie-break before cutting at the limit", () => {
    const ranked = [
      entry("old", 60, 0),
      entry("new", 60, 5),
      entry("top", 80, 0),
    ];

    expect(idsOf(selectTopMatches(ranked, 2))).toEqual(["top", "new"]);
  });

  it("keeps each job's score, summary, reasons and missing information", () => {
    const [match] = selectTopMatches([entry("a", 42)], 1);

    expect(match).toMatchObject({
      score: 42,
      fitSummary: "Fit a",
      reasons: ["Reason a"],
      missingInformation: ["Missing a"],
    });
  });

  it("does not reorder the list it was given", () => {
    const ranked = [entry("a", 10), entry("b", 90)];

    selectTopMatches(ranked, 2);

    expect(ranked.map((item) => item.job.id)).toEqual(["a", "b"]);
  });
});
