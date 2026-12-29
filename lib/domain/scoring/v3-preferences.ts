import {
  COMPANY_VALUE_LABELS,
  matchCompanyValues,
} from "../company-value-preferences";
import { SECTOR_LABELS, type KnownSizeBand } from "../employer-profile";
import type { EmploymentType } from "../employment-type";
import type {
  EmployerFacts,
  FeatureResult,
  JobInsightsForScoring,
  MatchPreferences,
} from "./rules-v3-types";
import { preferenceBadge, warningBadge } from "./v3-badges";
import { RULES_V3_WEIGHTS } from "./rules-v3-weights";

export function sectorV3(
  preferences: MatchPreferences,
  employer: EmployerFacts | null,
): FeatureResult {
  const sector = employer?.sector ?? null;
  if (sector === null) return { points: 0 };
  if (preferences.unwantedSectors.includes(sector)) {
    return {
      points: 0,
      badges: [warningBadge("Sector you avoid")],
      watchOut: `${SECTOR_LABELS[sector]} is a sector you avoid`,
      gate: "unwanted_sector",
    };
  }
  if (!preferences.desiredSectors.includes(sector)) return { points: 0 };
  return {
    points: RULES_V3_WEIGHTS.desiredSector,
    reason: `In a sector you like: ${SECTOR_LABELS[sector]}`,
  };
}

function isKnownSize(
  sizes: readonly KnownSizeBand[],
  band: EmployerFacts["sizeBand"],
): boolean {
  for (const size of sizes) if (size === band) return true;
  return false;
}

export function companySizeV3(
  preferences: MatchPreferences,
  employer: EmployerFacts | null,
): FeatureResult {
  if (!employer || !isKnownSize(preferences.companySizes, employer.sizeBand)) {
    return { points: 0 };
  }
  return {
    points: RULES_V3_WEIGHTS.companySize,
    reason: "A company size you prefer",
  };
}

export function companyValuesV3(
  preferences: MatchPreferences,
  insights: JobInsightsForScoring | null,
): FeatureResult {
  const chosen = preferences.companyValues;
  if (chosen.length === 0 || !insights) return { points: 0 };
  const matched = matchCompanyValues(chosen, [
    ...insights.companyValues,
    ...insights.benefits,
  ]);
  if (matched.length === 0) return { points: 0 };
  const names: string[] = [];
  for (const key of matched) names.push(COMPANY_VALUE_LABELS[key]);
  return {
    points: (RULES_V3_WEIGHTS.companyValues * matched.length) / chosen.length,
    reason: `Shares your values: ${names.join(", ")}`,
  };
}

export function visaV3(
  preferences: MatchPreferences,
  employer: EmployerFacts | null,
): FeatureResult {
  if (!preferences.needsVisaSponsorship) return { points: 0 };
  if (employer?.visaSponsorListed === true) {
    return {
      points: RULES_V3_WEIGHTS.licensedSponsor,
      badges: [preferenceBadge("Licensed sponsor")],
      reason: "On the Home Office register of licensed sponsors",
    };
  }
  return { points: 0, watchOut: "Visa sponsorship not confirmed" };
}

const UNWANTED_TYPE_LABELS = {
  permanent: { badge: "Permanent role", watchOut: "This is a permanent role" },
  contract: { badge: "Contract role", watchOut: "This is a contract role" },
} as const;

export function employmentTypeV3(
  preferences: MatchPreferences,
  employmentType: EmploymentType,
): FeatureResult {
  const wanted = preferences.employmentTypes;
  if (wanted.length === 0 || employmentType === "unknown") {
    return { points: 0 };
  }
  if (wanted.includes(employmentType)) {
    return { points: RULES_V3_WEIGHTS.employmentType };
  }
  const labels = UNWANTED_TYPE_LABELS[employmentType];
  return {
    points: 0,
    badges: [warningBadge(labels.badge)],
    watchOut: labels.watchOut,
  };
}
