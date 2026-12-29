import type { ScoringProfile } from "@/lib/domain/scoring/rules-v3";
import { toMatchPreferences } from "./match-preferences";
import type { StoredProfileDetails } from "./read-profile-details";

type ScoringWorkMode = ScoringProfile["workModes"][number];
type ScoringPayPeriod = ScoringProfile["payPeriod"];

function toScoringWorkModes(workModes: readonly string[]): ScoringWorkMode[] {
  const modes: ScoringWorkMode[] = [];
  for (const mode of workModes) {
    if (mode === "remote" || mode === "hybrid" || mode === "in_office") {
      modes.push(mode);
    }
  }
  return modes;
}

function toScoringPayPeriod(period: string | null): ScoringPayPeriod {
  return period === "year" || period === "day" ? period : null;
}

export function toScoringProfile(stored: StoredProfileDetails): ScoringProfile {
  const { profile } = stored;
  const experiences: ScoringProfile["experiences"][number][] = [];
  for (const experience of stored.experiences) {
    experiences.push({
      title: experience.title,
      startMonth: experience.startMonth,
      endMonth: experience.endMonth,
      isCurrent: experience.endMonth === null,
      skills: experience.skills,
    });
  }
  return {
    targetRoles: profile.targetRoles,
    minimumPay: profile.minimumPay,
    payCurrency: profile.payCurrency,
    payPeriod: toScoringPayPeriod(profile.payPeriod),
    homeTownKey: profile.homeTownKey,
    maxDistanceMiles: profile.maxDistanceMiles,
    willingToRelocate: profile.willingToRelocate,
    workModes: toScoringWorkModes(profile.workModes),
    experiences,
    projects: stored.projects,
    extraSkills: profile.extraSkills,
    ...toMatchPreferences(profile),
  };
}
