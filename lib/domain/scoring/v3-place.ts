import { positiveBadge, warningBadge } from "./v3-badges";
import { isRemoteFriendly, nearestJobPlace } from "../distance";
import { toApiWorkMode } from "../work-mode";
import type {
  FeatureResult,
  ScorableJobV3,
  ScoringProfile,
} from "./rules-v3-types";
import { RULES_V3_WEIGHTS } from "./rules-v3-weights";

const DISTANCE_TOLERANCE = 1.1;

type PlaceJob = Pick<
  ScorableJobV3,
  "locationScope" | "workMode" | "jobLocationKeys"
>;
type PlaceProfile = Pick<
  ScoringProfile,
  "homeTownKey" | "maxDistanceMiles" | "willingToRelocate" | "workModes"
>;

function workModeUnwanted(profile: PlaceProfile, job: PlaceJob): boolean {
  if (profile.workModes.length === 0 || job.workMode === "unspecified") {
    return false;
  }
  return !profile.workModes.includes(job.workMode);
}

export function placeV3(profile: PlaceProfile, job: PlaceJob): FeatureResult {
  if (job.locationScope === "non_uk") {
    return {
      points: 0,
      watchOut: "Based outside the UK",
      gate: "location_scope",
    };
  }
  if (workModeUnwanted(profile, job)) {
    return { points: 0, watchOut: "Not a work mode you chose" };
  }
  if (isRemoteFriendly(job.locationScope, toApiWorkMode(job.workMode))) {
    return {
      points: RULES_V3_WEIGHTS.placeFits,
      badges: [positiveBadge("Remote (UK)")],
      reason: "Remote within the UK",
    };
  }
  if (profile.homeTownKey === null || profile.maxDistanceMiles === null) {
    return { points: RULES_V3_WEIGHTS.placeFits };
  }
  const nearest = nearestJobPlace(profile.homeTownKey, job.jobLocationKeys);
  if (!nearest) return { points: RULES_V3_WEIGHTS.placeUnknown };
  if (nearest.miles <= profile.maxDistanceMiles * DISTANCE_TOLERANCE) {
    return {
      points: RULES_V3_WEIGHTS.placeFits,
      badges: [positiveBadge(`Within ${profile.maxDistanceMiles} miles`)],
      reason: `About ${nearest.miles} miles from home`,
    };
  }
  return {
    points: 0,
    badges: [warningBadge(`Far away (≈ ${nearest.miles} miles)`)],
    watchOut: `About ${nearest.miles} miles from home`,
    gate: profile.willingToRelocate ? "distance" : "beyond_distance",
  };
}
