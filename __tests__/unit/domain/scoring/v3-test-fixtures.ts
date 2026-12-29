import type { Job } from "@/db/job-schema";
import {
  NO_MATCH_PREFERENCES,
  type EmployerFacts,
  type JobInsightsForScoring,
  type ScorableJobV3,
  type ScoringProfile,
} from "@/lib/domain/scoring/rules-v3-types";
import { jobFixture } from "../../search/search-test-fixtures";

export const NOW = new Date("2026-12-25T09:00:00Z");

export const MID_FRONTEND_EXPERIENCE: ScoringProfile["experiences"][number] = {
  title: "Frontend Engineer",
  startMonth: "2023-01-01",
  endMonth: null,
  isCurrent: true,
  skills: ["React", "TypeScript", "CSS"],
};

export function scoringProfile(
  overrides: Partial<ScoringProfile> = {},
): ScoringProfile {
  return {
    targetRoles: ["Frontend Engineer"],
    minimumPay: 50000,
    payCurrency: "GBP",
    payPeriod: "year",
    homeTownKey: "reading",
    maxDistanceMiles: 50,
    willingToRelocate: true,
    workModes: ["remote", "hybrid"],
    experiences: [MID_FRONTEND_EXPERIENCE],
    projects: [],
    extraSkills: [],
    ...NO_MATCH_PREFERENCES,
    ...overrides,
  };
}

export const FINTECH_SCALEUP: EmployerFacts = {
  sector: "fintech",
  sizeBand: "scaleup",
  visaSponsorListed: true,
};

export function scorableJob(
  overrides: Partial<Job> = {},
  employer: EmployerFacts | null = null,
): Job & ScorableJobV3 {
  return {
    ...jobFixture({
      title: "Frontend Engineer",
      seniority: "mid",
      locationText: "London, UK",
      jobLocationKeys: ["london"],
      workMode: "hybrid",
      salaryMin: 55000,
      salaryMax: 65000,
      salaryCurrency: "GBP",
      salaryPeriod: "year",
      postedAt: NOW,
      firstSeenAt: NOW,
      ...overrides,
    }),
    employer,
  };
}

export function scoringInsights(
  overrides: Partial<JobInsightsForScoring> = {},
): JobInsightsForScoring {
  return {
    requiredSkills: ["React", "TypeScript"],
    niceToHaveSkills: [],
    minYearsRequired: null,
    seniorityHint: null,
    companyValues: [],
    benefits: [],
    ...overrides,
  };
}
