import { describe, expect, it } from "vitest";
import type { NormalisedJob } from "@/lib/ats/job-schema";
import { computeContentHash } from "@/lib/jobs/content-hash";

const job: NormalisedJob = {
  externalSource: "lever",
  externalId: "abc",
  title: "Backend Engineer",
  seniority: "unknown",
  locationText: "Remote",
  locationScope: "unknown",
  locationPlaces: [],
  locationHints: [],
  workMode: "remote",
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: null,
  description: "Build services.",
  applyUrl: "https://jobs.lever.co/example/abc",
  postedAt: null,
};

describe("computeContentHash", () => {
  it("keeps the hash when only the location hints change", () => {
    const withHints = { ...job, locationHints: ["GB", "London"] };

    expect(computeContentHash(withHints)).toBe(computeContentHash(job));
  });
});
