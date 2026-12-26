import type { StoredProfileDetails } from "@/lib/accounts/read-profile-details";
import { toScoringProfile } from "@/lib/accounts/scoring-profile";
import {
  findGazetteerPlace,
  isRemoteFriendly,
  nearestJobPlace,
} from "@/lib/domain/distance";
import type {
  ScorableJobV3,
  ScoringProfile,
} from "@/lib/domain/scoring/rules-v3-types";
import { pluralYears } from "@/lib/domain/plural-years";
import { totalYears, type DatedExperience } from "@/lib/domain/profile-years";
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
    roles: profile.targetRoles.slice(0, MAX_ROLES),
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

export function toSearchScoringProfile(
  stored: StoredProfileDetails,
  criteria: SearchCriteria,
): ScoringProfile {
  const payPeriod = scoringPayPeriod(criteria.salaryPeriod);
  const hasPay = criteria.minSalary !== undefined && payPeriod !== null;
  const workMode = toDatabaseWorkMode(criteria.workMode);
  return {
    ...toScoringProfile(stored),
    targetRoles: criteria.roles.map((role) => role.title),
    minimumPay: hasPay ? (criteria.minSalary ?? null) : null,
    payCurrency: hasPay ? (criteria.salaryCurrency ?? null) : null,
    payPeriod: hasPay ? payPeriod : null,
    workModes: workMode === "unspecified" ? [] : [workMode],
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

const MAX_NOTED_ROLES = 3;

type PastRole = { title: string; periods: DatedExperience[] };

function pastRoles(stored: StoredProfileDetails): PastRole[] {
  const byTitle = new Map<string, PastRole>();
  for (const experience of stored.experiences) {
    const key = experience.title.trim().toLowerCase();
    const role = byTitle.get(key) ?? {
      title: experience.title.trim(),
      periods: [],
    };
    role.periods.push({
      title: experience.title,
      startMonth: experience.startMonth,
      endMonth: experience.endMonth,
      isCurrent: experience.endMonth === null,
    });
    byTitle.set(key, role);
  }
  return [...byTitle.values()];
}

function yearsLabel(years: number): string {
  return years === 0 ? "less than a year" : pluralYears(years);
}

function moreRolesLabel(count: number): string {
  return count === 1 ? "1 more role" : `${count} more roles`;
}

export function profileExperienceNote(
  stored: StoredProfileDetails,
  now: Date,
): string | null {
  const roles: { title: string; years: number }[] = [];
  for (const role of pastRoles(stored)) {
    roles.push({ title: role.title, years: totalYears(role.periods, now) });
  }
  if (roles.length === 0) return null;
  roles.sort((a, b) => b.years - a.years);
  const named: string[] = [];
  for (const role of roles.slice(0, MAX_NOTED_ROLES)) {
    named.push(`${role.title}, ${yearsLabel(role.years)}`);
  }
  const hidden = roles.length - named.length;
  const list = named.join("; ");
  const more = hidden > 0 ? ` and ${moreRolesLabel(hidden)}` : "";
  return `Matching on your experience: ${list}${more}.`;
}
