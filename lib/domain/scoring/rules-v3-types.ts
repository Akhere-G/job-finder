import type { Seniority } from "../classify-seniority";
import type { CompanyValueKey } from "../company-value-preferences";
import type {
  CompanySizeBand,
  EmployerSector,
  KnownSizeBand,
} from "../employer-profile";
import type { EmploymentType, KnownEmploymentType } from "../employment-type";
import type { MATCH_VERDICTS } from "../daily-match-limits";
import type { DatedExperience } from "../profile-years";
import type { DatabaseWorkMode } from "../work-mode";
import type { ScorableJob } from "./scoring-types";

export type MatchPreferences = {
  desiredSectors: readonly EmployerSector[];
  unwantedSectors: readonly EmployerSector[];
  companyValues: readonly CompanyValueKey[];
  companySizes: readonly KnownSizeBand[];
  needsVisaSponsorship: boolean;
  employmentTypes: readonly KnownEmploymentType[];
};

export const NO_MATCH_PREFERENCES: MatchPreferences = {
  desiredSectors: [],
  unwantedSectors: [],
  companyValues: [],
  companySizes: [],
  needsVisaSponsorship: false,
  employmentTypes: [],
};

export type ScoringProject = { name?: string; skills: readonly string[] };

export type ScoringProfile = MatchPreferences & {
  targetRoles: readonly string[];
  minimumPay: number | null;
  payCurrency: string | null;
  payPeriod: string | null;
  homeTownKey: string | null;
  maxDistanceMiles: number | null;
  willingToRelocate: boolean;
  workModes: readonly DatabaseWorkMode[];
  experiences: readonly (DatedExperience & { skills: readonly string[] })[];
  projects: readonly ScoringProject[];
  extraSkills: readonly string[];
};

export type JobInsightsForScoring = {
  requiredSkills: readonly string[];
  niceToHaveSkills: readonly string[];
  minYearsRequired: number | null;
  seniorityHint: Seniority | null;
  companyValues: readonly string[];
  benefits: readonly string[];
};

export type EmployerFacts = {
  sector: EmployerSector | null;
  sizeBand: CompanySizeBand;
  visaSponsorListed: boolean | null;
};

export type ScorableJobV3 = ScorableJob & {
  jobLocationKeys: readonly string[];
  employmentType: EmploymentType;
  employer: EmployerFacts | null;
};

export type MatchVerdict = (typeof MATCH_VERDICTS)[number];

export type BadgeTone = "sage" | "red" | "grey";

export type MatchBadge = { label: string; tone: BadgeTone };

export type RankedBadge = MatchBadge & { rank: number };

export type MatchGate =
  | "seniority"
  | "years_asked"
  | "pay"
  | "distance"
  | "beyond_distance"
  | "location_scope"
  | "unwanted_sector";

export type FeatureResult = {
  points: number;
  badges?: RankedBadge[];
  reason?: string;
  watchOut?: string;
  gate?: MatchGate;
};

export type JobAssessment = {
  score: number;
  verdict: MatchVerdict;
  badges: MatchBadge[];
  reasons: string[];
  watchOut: string[];
  gates: MatchGate[];
  dailyMatchEligible: boolean;
};
