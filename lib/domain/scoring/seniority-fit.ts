import type { Seniority } from "../classify-seniority";

export type KnownSeniority = Exclude<Seniority, "unknown">;

const NO_MAX_YEARS = Number.POSITIVE_INFINITY;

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
