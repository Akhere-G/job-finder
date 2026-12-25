import { positiveBadge, warningBadge } from "./v3-badges";
import type { Seniority } from "../classify-seniority";
import { pluralYears } from "../plural-years";
import type { FeatureResult } from "./rules-v3-types";
import {
  GATED_BANDS_ABOVE,
  RULES_V3_WEIGHTS,
  YEARS_ASKED_TOLERANCE,
} from "./rules-v3-weights";
import { bandIndexOf, userBandIndex } from "./seniority-fit";

const ABOVE_LEVEL = "Above your current level";

export function jobSeniority(
  titleSeniority: Seniority,
  hint: Seniority | null,
): Seniority {
  if (titleSeniority !== "unknown") return titleSeniority;
  return hint ?? "unknown";
}

export function seniorityV3(
  years: number,
  seniority: Seniority,
): FeatureResult {
  if (seniority === "unknown") {
    return { points: RULES_V3_WEIGHTS.seniorityUnknown };
  }
  const bandsAbove = bandIndexOf(seniority) - userBandIndex(years);
  if (bandsAbove === 0) {
    return {
      points: RULES_V3_WEIGHTS.senioritySameBand,
      badges: [positiveBadge("Your level")],
      reason: `Suits your ${pluralYears(years)} of experience`,
    };
  }
  if (bandsAbove < 0) return { points: RULES_V3_WEIGHTS.seniorityBelow };
  return {
    points: RULES_V3_WEIGHTS.seniorityAbove,
    badges: [warningBadge(ABOVE_LEVEL)],
    watchOut: `Pitched above your ${pluralYears(years)} of experience`,
    gate: bandsAbove >= GATED_BANDS_ABOVE ? "seniority" : undefined,
  };
}

export function yearsAskedV3(
  years: number,
  minYearsRequired: number | null,
): FeatureResult {
  if (minYearsRequired === null) return { points: 0 };
  if (minYearsRequired <= years + YEARS_ASKED_TOLERANCE) return { points: 0 };
  return {
    points: 0,
    watchOut: `Asks for ${pluralYears(minYearsRequired)} of experience`,
    gate: "years_asked",
  };
}
