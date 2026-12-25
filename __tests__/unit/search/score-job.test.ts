import { describe, expect, it } from "vitest";
import { RULES_V2_WEIGHTS } from "@/lib/config/parse-config";
import { scoreJobV2 } from "@/lib/domain/scoring/rules-v2";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { rankJob } from "@/lib/search/job-ranker";
import { hybridScoringVersion, scoreJob } from "@/lib/search/score-job";
import { jobFixture } from "./search-test-fixtures";

const NOW = new Date("2026-12-24T09:00:00Z");
const CRITERIA = searchCriteriaSchema.parse({
  roles: [{ title: "Backend Engineer", yearsExperience: 3 }],
  location: "london",
  workMode: "hybrid",
  skills: ["TypeScript"],
});

describe("scoreJob", () => {
  it("scores with the scorer the version names", () => {
    const job = jobFixture();

    expect(scoreJob(CRITERIA, job, "rules-v2", NOW)).toEqual(
      scoreJobV2(CRITERIA, job, RULES_V2_WEIGHTS, NOW),
    );
    expect(scoreJob(CRITERIA, job, "rules-v1.1", NOW)).toEqual(
      rankJob(CRITERIA, job),
    );
  });

  it("names the hybrid version after the rules version it blends", () => {
    expect(hybridScoringVersion("rules-v1.1")).toBe("hybrid-v1");
    expect(hybridScoringVersion("rules-v2")).toBe("hybrid-v2");
  });
});
