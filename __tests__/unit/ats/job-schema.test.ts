import { describe, expect, it } from "vitest";
import { normalisedJobSchema } from "@/lib/ats/job-schema";

const validJob = {
  externalSource: "greenhouse",
  externalId: "4012345",
  title: "Senior Backend Engineer",
  seniority: "senior",
  locationText: "London, UK",
  locationScope: "uk",
  locationPlaces: ["London"],
  locationHints: ["United Kingdom"],
  workMode: "hybrid",
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: null,
  description: "Build and ship backend services.",
  applyUrl: "https://boards.greenhouse.io/acme/jobs/4012345",
  postedAt: new Date("2026-11-30T09:00:00.000Z"),
};

const fullSalary = {
  salaryMin: 60_000,
  salaryMax: 80_000,
  salaryCurrency: "GBP",
  salaryPeriod: "year",
};

describe("normalisedJobSchema", () => {
  it.each([
    { name: "hints that are strings", locationHints: ["GB"], accepted: true },
    { name: "missing hints", locationHints: undefined, accepted: false },
    {
      name: "a hint that is not a string",
      locationHints: [826],
      accepted: false,
    },
  ])("location hints: $name -> $accepted", ({ locationHints, accepted }) => {
    const result = normalisedJobSchema.safeParse({
      ...validJob,
      locationHints,
    });

    expect(result.success).toBe(accepted);
  });

  it.each([
    {
      applyUrl: "https://boards.greenhouse.io/acme/jobs/1",
      accepted: true,
    },
    { applyUrl: "http://boards.greenhouse.io/acme/jobs/1", accepted: false },
    { applyUrl: "javascript:alert(1)", accepted: false },
    { applyUrl: "data:text/html,x", accepted: false },
  ])(
    "accepts only https apply URLs: $applyUrl -> $accepted",
    ({ applyUrl, accepted }) => {
      const result = normalisedJobSchema.safeParse({ ...validJob, applyUrl });

      expect(result.success).toBe(accepted);
    },
  );

  it.each([
    { name: "no salary", salary: {}, accepted: true },
    { name: "a full salary", salary: fullSalary, accepted: true },
    {
      name: "a minimum above the maximum",
      salary: { ...fullSalary, salaryMin: 90_000 },
      accepted: false,
    },
    {
      name: "a salary without a currency",
      salary: { ...fullSalary, salaryCurrency: null },
      accepted: false,
    },
    {
      name: "a salary without a period",
      salary: { ...fullSalary, salaryPeriod: null },
      accepted: false,
    },
    {
      name: "a zero maximum without a currency or period",
      salary: { salaryMin: null, salaryMax: 0 },
      accepted: false,
    },
  ])("salary rules: $name -> $accepted", ({ salary, accepted }) => {
    const result = normalisedJobSchema.safeParse({ ...validJob, ...salary });

    expect(result.success).toBe(accepted);
  });
});
