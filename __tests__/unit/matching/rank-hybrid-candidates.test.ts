import { describe, expect, it } from "vitest";
import {
  rankHybridCandidates,
  SIMILAR_TO_SEARCH_REASON,
  SIMILAR_TO_SEARCH_THRESHOLD,
} from "@/lib/matching/rank-hybrid-candidates";
import { MAX_REASONS } from "@/lib/search/job-ranker";
import type { SearchCriteria } from "@/lib/search/criteria";
import { jobFixture } from "../search/search-test-fixtures";

const WEIGHTS = { rules: 0.6, searchSimilarity: 0.25, profileSimilarity: 0.15 };
const HIGH_SIMILARITY = 0.95;
const LOW_SIMILARITY = SIMILAR_TO_SEARCH_THRESHOLD - 0.1;

const CRITERIA: SearchCriteria = {
  roles: [{ title: "backend engineer" }],
  location: "london",
  workMode: "hybrid",
  limit: 20,
};

const BOARD = {
  id: "20000000-0000-4000-8000-000000000001",
  employer: {
    id: "30000000-0000-4000-8000-000000000001",
    name: "Example Ltd",
    websiteUrl: "https://example.com",
    sector: null,
    sizeBand: "unknown",
    visaSponsorListed: null,
  },
} as const;

function rankedReasons(
  jobOverrides: Parameters<typeof jobFixture>[0],
  searchSimilarity: number | null,
): string[] {
  const job = { ...jobFixture(jobOverrides), board: BOARD };
  const [ranked] = rankHybridCandidates(
    CRITERIA,
    [{ job, searchSimilarity, profileSimilarity: null }],
    WEIGHTS,
  );
  return ranked.rank.reasons;
}

describe("rankHybridCandidates reasons", () => {
  it("keeps the similarity reason when the rules already gave the most reasons", () => {
    const reasons = rankedReasons(
      { title: "Backend Engineer" },
      HIGH_SIMILARITY,
    );

    expect(reasons).toHaveLength(MAX_REASONS);
    expect(reasons).toEqual([
      "Title matches backend engineer",
      "Listed location includes London",
      SIMILAR_TO_SEARCH_REASON,
    ]);
  });

  it("omits the similarity reason below the threshold", () => {
    const reasons = rankedReasons(
      { title: "Backend Engineer" },
      LOW_SIMILARITY,
    );

    expect(reasons).toEqual([
      "Title matches backend engineer",
      "Listed location includes London",
      "Matches your preferred work mode",
    ]);
  });

  it("omits the similarity reason when there is no search similarity", () => {
    const reasons = rankedReasons({ title: "Backend Engineer" }, null);

    expect(reasons).not.toContain(SIMILAR_TO_SEARCH_REASON);
  });

  it("adds the similarity reason after all rules reasons when there is room", () => {
    const reasons = rankedReasons(
      { title: "Pastry Chef", workMode: "in_office" },
      HIGH_SIMILARITY,
    );

    expect(reasons).toEqual([
      "Listed location includes London",
      SIMILAR_TO_SEARCH_REASON,
    ]);
  });

  it("includes the similarity reason exactly at the threshold", () => {
    const reasons = rankedReasons(
      { title: "Backend Engineer" },
      SIMILAR_TO_SEARCH_THRESHOLD,
    );

    expect(reasons).toContain(SIMILAR_TO_SEARCH_REASON);
    expect(reasons.length).toBeLessThanOrEqual(MAX_REASONS);
  });
});
