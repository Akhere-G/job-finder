import type { StoredProfileDetails } from "@/lib/accounts/read-profile-details";
import {
  findGazetteerPlace,
  isRemoteFriendly,
  nearestJobPlace,
} from "@/lib/domain/distance";
import type {
  ScorableJobV3,
  ScoringProfile,
} from "@/lib/domain/scoring/rules-v3-types";
import { UK_LOCATION_KEYS } from "@/lib/domain/uk-locations";
import { toApiWorkMode, toDatabaseWorkMode } from "@/lib/domain/work-mode";
import { MAX_ROLES, type SearchCriteria } from "./criteria";
import { defaultSearchValues, type SearchValues } from "./search-query";

type ScoringPayPeriod = ScoringProfile["payPeriod"];

function locationKeyOf(homeTownKey: string | null): string {
  const key = UK_LOCATION_KEYS.find((location) => location === homeTownKey);
  return key ?? defaultSearchValues.location;
}

function workModeOf(stored: StoredProfileDetails): string {
  const [only, ...others] = stored.profile.workModes;
  if (!only || others.length > 0) return defaultSearchValues.workMode;
  return toApiWorkMode(only);
}

function profileRoles(targetRoles: readonly string[]): SearchValues["roles"] {
  if (targetRoles.length === 0) return defaultSearchValues.roles;
  return targetRoles.slice(0, MAX_ROLES).map((title) => ({ title, years: "" }));
}

export function profileSearchValues(
  stored: StoredProfileDetails,
): SearchValues {
  const { profile } = stored;
  const hasPay =
    profile.minimumPay !== null &&
    profile.payPeriod !== null &&
    profile.payCurrency !== null;
  return {
    ...defaultSearchValues,
    roles: profileRoles(profile.targetRoles),
    location: locationKeyOf(profile.homeTownKey),
    workMode: workModeOf(stored),
    minSalary: hasPay ? String(profile.minimumPay) : "",
    salaryPeriod:
      (hasPay && profile.payPeriod) || defaultSearchValues.salaryPeriod,
    salaryCurrency:
      (hasPay && profile.payCurrency) || defaultSearchValues.salaryCurrency,
  };
}

function scoringPayPeriod(
  period: SearchCriteria["salaryPeriod"],
): ScoringPayPeriod {
  return period === "year" || period === "day" ? period : null;
}

export function toScoringProfile(
  stored: StoredProfileDetails,
  criteria: SearchCriteria,
): ScoringProfile {
  const payPeriod = scoringPayPeriod(criteria.salaryPeriod);
  const hasPay = criteria.minSalary !== undefined && payPeriod !== null;
  const workMode = toDatabaseWorkMode(criteria.workMode);
  return {
    targetRoles: criteria.roles.map((role) => role.title),
    minimumPay: hasPay ? (criteria.minSalary ?? null) : null,
    payCurrency: hasPay ? (criteria.salaryCurrency ?? null) : null,
    payPeriod: hasPay ? payPeriod : null,
    homeTownKey: stored.profile.homeTownKey,
    maxDistanceMiles: stored.profile.maxDistanceMiles,
    workModes: workMode === "unspecified" ? [] : [workMode],
    experiences: stored.experiences.map((experience) => ({
      title: experience.title,
      startMonth: experience.startMonth,
      endMonth: experience.endMonth,
      isCurrent: experience.endMonth === null,
      skills: experience.skills,
    })),
    projects: stored.projects.map((project) => ({ skills: project.skills })),
    extraSkills: stored.profile.extraSkills,
  };
}

export function searchOrigin(
  stored: StoredProfileDetails | null,
  criteria: SearchCriteria,
): string | null {
  if (stored?.profile.homeTownKey) return stored.profile.homeTownKey;
  return findGazetteerPlace(criteria.location)?.key ?? null;
}

type DistanceJob = Pick<
  ScorableJobV3,
  "locationScope" | "workMode" | "jobLocationKeys"
>;

export function jobDistanceMiles(
  origin: string | null,
  job: DistanceJob,
): number | null {
  if (isRemoteFriendly(job.locationScope, toApiWorkMode(job.workMode))) {
    return 0;
  }
  if (origin === null) return null;
  return nearestJobPlace(origin, job.jobLocationKeys)?.miles ?? null;
}
