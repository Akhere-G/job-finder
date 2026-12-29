import type { TokenValue } from "@/components/search/TokenInput";
import type { MatchPreferenceValues } from "@/lib/accounts/match-preferences";
import type { ExperiencePeriod } from "@/lib/domain/derive-experience";
import { tokensWithDraft } from "@/lib/search/search-field-options";
import type { StoredProfile } from "./profile-requests";

export type WorkModeValue = "remote" | "hybrid" | "in-office";
export type PayPeriodValue = "year" | "day";

export type ExperienceValues = {
  title: string;
  company: string;
  description: string;
  startMonth: string;
  startYear: string;
  isCurrent: boolean;
  endMonth: string;
  endYear: string;
  skills: TokenValue;
};

export type ProjectValues = {
  name: string;
  description: string;
  skills: TokenValue;
};

export type ProfileValues = {
  targetRoles: TokenValue;
  minimumPay: string;
  payPeriod: PayPeriodValue;
  homeTown: string;
  maxDistance: string;
  willingToRelocate: boolean;
  workModes: WorkModeValue[];
  experiences: ExperienceValues[];
  projects: ProjectValues[];
  extraSkills: TokenValue;
} & MatchPreferenceValues;

export const NO_PREFERENCES: MatchPreferenceValues = {
  desiredSectors: [],
  unwantedSectors: [],
  companyValues: [],
  companySizes: [],
  needsVisaSponsorship: false,
  employmentTypes: [],
};

function preferenceValues(
  profile: StoredProfile | null,
): MatchPreferenceValues {
  if (!profile) return { ...NO_PREFERENCES };
  return {
    desiredSectors: profile.desiredSectors,
    unwantedSectors: profile.unwantedSectors,
    companyValues: profile.companyValues,
    companySizes: profile.companySizes,
    needsVisaSponsorship: profile.needsVisaSponsorship,
    employmentTypes: profile.employmentTypes,
  };
}

export type HomeTownLookup = (label: string) => string | null;

const MONTH_PARTS = /^(\d{4})-(\d{2})$/;
const PAY_SEPARATORS = /[,\s£]/g;
const WHOLE_NUMBER = /^\d+$/;

export const NO_DISTANCE = "";

function tokens(values: string[]): TokenValue {
  return { tokens: values, draft: "" };
}

export function splitMonth(month: string | null): {
  month: string;
  year: string;
} {
  const match = month ? MONTH_PARTS.exec(month) : null;
  return match ? { year: match[1], month: match[2] } : { year: "", month: "" };
}

export function homeTownLabel(place: { name: string; county: string }) {
  return `${place.name}, ${place.county}`;
}

export function emptyExperience(): ExperienceValues {
  return {
    title: "",
    company: "",
    description: "",
    startMonth: "",
    startYear: "",
    isCurrent: false,
    endMonth: "",
    endYear: "",
    skills: tokens([]),
  };
}

export function emptyProject(): ProjectValues {
  return { name: "", description: "", skills: tokens([]) };
}

export function toFormValues(profile: StoredProfile | null): ProfileValues {
  const miles = profile?.maxDistanceMiles ?? null;
  const experiences: ExperienceValues[] = [];
  for (const experience of profile?.experiences ?? []) {
    const start = splitMonth(experience.startMonth);
    const end = splitMonth(experience.endMonth);
    experiences.push({
      title: experience.title,
      company: experience.company ?? "",
      description: experience.description,
      startMonth: start.month,
      startYear: start.year,
      isCurrent: experience.endMonth === null,
      endMonth: end.month,
      endYear: end.year,
      skills: tokens(experience.skills),
    });
  }
  const projects: ProjectValues[] = [];
  for (const project of profile?.projects ?? []) {
    projects.push({ ...project, skills: tokens(project.skills) });
  }
  return {
    targetRoles: tokens(profile?.targetRoles ?? []),
    minimumPay: profile?.minimumPay
      ? profile.minimumPay.amount.toLocaleString("en-GB")
      : "",
    payPeriod: profile?.minimumPay?.period ?? "year",
    homeTown: profile?.homeTown ? homeTownLabel(profile.homeTown) : "",
    maxDistance: miles === null ? NO_DISTANCE : String(miles),
    willingToRelocate: profile?.willingToRelocate ?? false,
    workModes: profile?.workModes ?? [],
    experiences,
    projects,
    extraSkills: tokens(profile?.extraSkills ?? []),
    ...preferenceValues(profile),
  };
}

export function joinMonth(year: string, month: string): string {
  return year && month ? `${year}-${month}` : "";
}

export function toExperiencePeriods(
  experiences: readonly ExperienceValues[],
): ExperiencePeriod[] {
  const periods: ExperiencePeriod[] = [];
  for (const experience of experiences) {
    periods.push({
      title: experience.title,
      startMonth: joinMonth(experience.startYear, experience.startMonth),
      endMonth: experience.isCurrent
        ? null
        : joinMonth(experience.endYear, experience.endMonth),
    });
  }
  return periods;
}

function readPay(text: string): number | string {
  const digits = text.replace(PAY_SEPARATORS, "");
  return WHOLE_NUMBER.test(digits) ? Number(digits) : text;
}

function readHomeTown(text: string, lookup: HomeTownLookup): string | null {
  const label = text.trim();
  if (!label) return null;
  return lookup(label) ?? label;
}

export function toProfileRequest(
  values: ProfileValues,
  {
    summary,
    expectedVersion,
    lookupHomeTown,
  }: {
    summary: string | null;
    expectedVersion: number;
    lookupHomeTown: HomeTownLookup;
  },
) {
  const pay = values.minimumPay.trim();
  const periods = toExperiencePeriods(values.experiences);
  return {
    summary,
    targetRoles: tokensWithDraft(values.targetRoles),
    minimumPay: pay ? { amount: readPay(pay), period: values.payPeriod } : null,
    homeTownKey: readHomeTown(values.homeTown, lookupHomeTown),
    maxDistanceMiles:
      values.maxDistance === NO_DISTANCE ? null : Number(values.maxDistance),
    willingToRelocate: values.willingToRelocate,
    workModes: values.workModes,
    experiences: values.experiences.map((experience, index) => ({
      title: experience.title,
      company: experience.company.trim() || null,
      description: experience.description,
      startMonth: periods[index].startMonth,
      endMonth: periods[index].endMonth,
      skills: tokensWithDraft(experience.skills),
    })),
    projects: values.projects.map((project) => ({
      name: project.name,
      description: project.description,
      skills: tokensWithDraft(project.skills),
    })),
    extraSkills: tokensWithDraft(values.extraSkills),
    desiredSectors: values.desiredSectors,
    unwantedSectors: values.unwantedSectors,
    companyValues: values.companyValues,
    companySizes: values.companySizes,
    needsVisaSponsorship: values.needsVisaSponsorship,
    employmentTypes: values.employmentTypes,
    expectedVersion,
  };
}
