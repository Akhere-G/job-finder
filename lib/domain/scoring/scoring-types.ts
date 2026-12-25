import type { Seniority } from "../classify-seniority";
import type { LocationScope } from "../classify-location";
import type { DatabaseWorkMode } from "../work-mode";

export type ScorableJob = {
  title: string;
  seniority: Seniority;
  locationScope: LocationScope;
  locationPlaces: string[];
  locationText: string | null;
  workMode: DatabaseWorkMode;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  description: string | null;
  postedAt: Date | null;
  firstSeenAt: Date;
};

export const FEATURE_ORDER = [
  "title",
  "seniority",
  "skills",
  "salary",
  "work_mode",
  "location",
  "recency",
] as const;

export type Feature = (typeof FEATURE_ORDER)[number];

export type Contribution = {
  feature: Feature;
  points: number;
  reason?: string;
  gap?: string;
  confirms?: string;
};

export type RulesV2Weights = {
  exactTitle: number;
  familyTitle: number;
  seniorityFit: number;
  seniorityNear: number;
  seniorityFarBelowPenalty: number;
  seniorityAbovePenalty: number;
  skillInTitle: number;
  skillInRequirements: number;
  skillInDescription: number;
  maxSkills: number;
  salaryMeets: number;
  salaryNear: number;
  workMode: number;
  location: number;
  partialLocation: number;
  recentWeek: number;
  recentMonth: number;
  missingInformationPenalty: number;
};

export type RulesScoringVersion = "rules-v1.1" | "rules-v2";
