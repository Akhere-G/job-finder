import { deriveExperience } from "@/lib/domain/derive-experience";
import { findGazetteerPlace } from "@/lib/domain/distance";
import {
  MAX_DISTANCE_MILES_OPTIONS,
  PROFILE_PAY_CURRENCIES,
} from "@/lib/domain/profile-limits";
import {
  toApiWorkMode,
  toDatabaseWorkMode,
  type DatabaseWorkMode,
} from "@/lib/domain/work-mode";
import type {
  ProfileDetails,
  ProfileExperienceInput,
} from "./profile-details-input";
import { toMatchPreferences } from "./match-preferences";
import type { StoredProfileDetails } from "./read-profile-details";

const MONTH_LENGTH = "YYYY-MM".length;
const FIRST_DAY_SUFFIX = "-01";
const [PAY_CURRENCY] = PROFILE_PAY_CURRENCIES;

type WantedWorkMode = ProfileDetails["workModes"][number];

function toMonth(date: string): string {
  return date.slice(0, MONTH_LENGTH);
}

export function toFirstOfMonth(month: string): string {
  return `${month}${FIRST_DAY_SUFFIX}`;
}

function toWantedWorkModes(
  modes: readonly DatabaseWorkMode[],
): WantedWorkMode[] {
  const wanted: WantedWorkMode[] = [];
  for (const mode of modes) {
    const apiMode = toApiWorkMode(mode);
    if (apiMode !== "unspecified") wanted.push(apiMode);
  }
  return wanted;
}

export function toDatabaseWorkModes(
  modes: readonly WantedWorkMode[],
): DatabaseWorkMode[] {
  return modes.map(toDatabaseWorkMode);
}

function toMinimumPay(
  profile: StoredProfileDetails["profile"],
): ProfileDetails["minimumPay"] {
  const { minimumPay, payPeriod } = profile;
  if (minimumPay === null || payPeriod === null || payPeriod === "hour") {
    return null;
  }
  return { amount: minimumPay, period: payPeriod };
}

function toMaxDistance(
  miles: number | null,
): ProfileDetails["maxDistanceMiles"] {
  return MAX_DISTANCE_MILES_OPTIONS.find((option) => option === miles) ?? null;
}

export function toProfileDetails(stored: StoredProfileDetails): ProfileDetails {
  const { profile } = stored;
  const experiences: ProfileExperienceInput[] = [];
  for (const experience of stored.experiences) {
    experiences.push({
      ...experience,
      startMonth: toMonth(experience.startMonth),
      endMonth:
        experience.endMonth === null ? null : toMonth(experience.endMonth),
    });
  }
  return {
    summary: profile.summary,
    targetRoles: profile.targetRoles,
    minimumPay: toMinimumPay(profile),
    homeTownKey: profile.homeTownKey,
    maxDistanceMiles: toMaxDistance(profile.maxDistanceMiles),
    willingToRelocate: profile.willingToRelocate,
    workModes: toWantedWorkModes(profile.workModes),
    experiences,
    projects: stored.projects,
    extraSkills: profile.extraSkills,
    ...toMatchPreferences(profile),
  };
}

function toStoredShape(details: ProfileDetails): StoredProfileDetails {
  return {
    profile: {
      summary: details.summary,
      version: 0,
      onboardedAt: null,
      targetRoles: details.targetRoles,
      minimumPay: details.minimumPay?.amount ?? null,
      payCurrency: details.minimumPay ? PAY_CURRENCY : null,
      payPeriod: details.minimumPay?.period ?? null,
      homeTownKey: details.homeTownKey,
      maxDistanceMiles: details.maxDistanceMiles,
      willingToRelocate: details.willingToRelocate,
      workModes: toDatabaseWorkModes(details.workModes),
      extraSkills: details.extraSkills,
      ...preferenceColumns(details),
    },
    experiences: details.experiences.map((experience) => ({
      ...experience,
      startMonth: toFirstOfMonth(experience.startMonth),
      endMonth:
        experience.endMonth === null
          ? null
          : toFirstOfMonth(experience.endMonth),
    })),
    projects: details.projects,
  };
}

export function preferenceColumns(details: ProfileDetails) {
  return {
    desiredSectors: details.desiredSectors,
    unwantedSectors: details.unwantedSectors,
    companyValues: details.companyValues,
    companySizes: details.companySizes,
    needsVisaSponsorship: details.needsVisaSponsorship,
    employmentTypes: details.employmentTypes,
  };
}

export function sameProfileDetails(
  stored: StoredProfileDetails,
  input: ProfileDetails,
): boolean {
  return (
    JSON.stringify(toProfileDetails(stored)) ===
    JSON.stringify(toProfileDetails(toStoredShape(input)))
  );
}

export function deriveProfileExperience(details: ProfileDetails, today: Date) {
  return deriveExperience(details.experiences, details.targetRoles, today);
}

export function toProfileDetailsResponse(
  stored: StoredProfileDetails,
  today: Date,
) {
  const details = toProfileDetails(stored);
  const homeTown =
    details.homeTownKey === null
      ? null
      : findGazetteerPlace(details.homeTownKey);
  return {
    ...details,
    minimumPay: details.minimumPay
      ? { ...details.minimumPay, currency: PAY_CURRENCY }
      : null,
    homeTown: homeTown
      ? { key: homeTown.key, name: homeTown.name, county: homeTown.county }
      : null,
    experience: deriveProfileExperience(details, today),
    version: stored.profile.version,
    onboardedAt: stored.profile.onboardedAt?.toISOString() ?? null,
  };
}
