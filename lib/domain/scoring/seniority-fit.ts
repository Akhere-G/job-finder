import type { Seniority } from "../classify-seniority";
import { pluralYears } from "../plural-years";
import type { Contribution, RulesV2Weights } from "./scoring-types";

export type KnownSeniority = Exclude<Seniority, "unknown">;

const NO_MAX_YEARS = Number.POSITIVE_INFINITY;
const ONE_BAND = 1;

const BANDS: readonly {
  seniority: KnownSeniority;
  min: number;
  max: number;
}[] = [
  { seniority: "intern", min: 0, max: 1 },
  { seniority: "junior", min: 0, max: 2 },
  { seniority: "mid", min: 2, max: 5 },
  { seniority: "senior", min: 5, max: 8 },
  { seniority: "lead", min: 8, max: NO_MAX_YEARS },
];

export function bandIndexOf(seniority: KnownSeniority): number {
  return BANDS.findIndex((band) => band.seniority === seniority);
}

export function userBandIndex(years: number): number {
  return BANDS.findLastIndex((band) => years >= band.min);
}

export function seniorityForYears(years: number): KnownSeniority {
  return BANDS[userBandIndex(years)].seniority;
}

export function seniorityFit(
  years: number | undefined,
  seniority: Seniority,
  roleTitle: string,
  weights: RulesV2Weights,
): Contribution | undefined {
  if (years === undefined || seniority === "unknown") return;
  const jobBand = bandIndexOf(seniority);
  const { min, max } = BANDS[jobBand];
  if (years >= min && years <= max) {
    return {
      feature: "seniority",
      points: weights.seniorityFit,
      reason: `Seniority suits your ${pluralYears(years)} as ${roleTitle}`,
      confirms: "experience",
    };
  }
  const bandsAbove = jobBand - userBandIndex(years);
  if (Math.abs(bandsAbove) <= ONE_BAND) {
    return { feature: "seniority", points: weights.seniorityNear };
  }
  if (bandsAbove > 0) {
    return {
      feature: "seniority",
      points: -weights.seniorityAbovePenalty,
      gap: `Asks for more experience than your ${pluralYears(years)} as ${roleTitle}`,
    };
  }
  return {
    feature: "seniority",
    points: -weights.seniorityFarBelowPenalty * (-bandsAbove - ONE_BAND),
  };
}
