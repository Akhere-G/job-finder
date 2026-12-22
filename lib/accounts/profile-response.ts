import type { Profile } from "@/db/profile-schema";

export function toProfileResponse(profile: Profile) {
  return {
    summary: profile.summary,
    skills: profile.skills,
    yearsExperience: profile.yearsExperience,
    version: profile.version,
    onboardedAt: profile.onboardedAt?.toISOString() ?? null,
  };
}
