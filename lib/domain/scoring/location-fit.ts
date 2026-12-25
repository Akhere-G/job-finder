import type { ApiWorkMode } from "../work-mode";
import { matchesUkLocation, type UkLocationKey } from "../uk-locations";
import type { ScorableJob } from "./scoring-types";

export type LocationVerdict =
  "matches" | "partial" | "doesnt_match" | "not_stated";

export type LocationFit = { verdict: LocationVerdict; detail: string };

type LocationCriteria = { location: UkLocationKey; workMode: ApiWorkMode };
type LocatedJob = Pick<
  ScorableJob,
  "locationScope" | "locationText" | "locationPlaces" | "workMode"
>;

export function locationFit(
  criteria: LocationCriteria,
  job: LocatedJob,
): LocationFit {
  if (job.locationScope === "unknown") {
    return { verdict: "not_stated", detail: "Job location unknown" };
  }
  if (job.locationScope === "non_uk") {
    return {
      verdict: "doesnt_match",
      detail: "Listed location is outside the UK",
    };
  }
  if (job.locationScope === "remote_uk_eligible") {
    return {
      verdict: "partial",
      detail: /\bemea\b/i.test(job.locationText ?? "")
        ? "Remote (EMEA) — check UK eligibility"
        : "Remote region listed — check UK eligibility",
    };
  }
  if (criteria.location === "uk") {
    return { verdict: "matches", detail: "Listed location is in the UK" };
  }
  const matchingPlace = job.locationPlaces.find((place) =>
    matchesUkLocation(place, criteria.location),
  );
  if (matchingPlace) {
    return {
      verdict: "matches",
      detail: `Listed location includes ${matchingPlace}`,
    };
  }
  const acceptsRemote =
    criteria.workMode === "remote" || criteria.workMode === "unspecified";
  if (acceptsRemote && job.workMode === "remote") {
    return { verdict: "matches", detail: "Remote role with a UK location" };
  }
  if (acceptsRemote || criteria.workMode === "hybrid") {
    return {
      verdict: "partial",
      detail: "UK location listed. Check whether it suits you.",
    };
  }
  return {
    verdict: "doesnt_match",
    detail: "Listed location isn't in your chosen area",
  };
}
