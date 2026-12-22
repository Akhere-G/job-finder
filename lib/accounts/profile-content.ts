import type { Profile } from "@/db/profile-schema";
import type { ProfileInput } from "./profile-input";

export function hasSameProfileContent(
  profile: Pick<Profile, "summary" | "skills" | "yearsExperience">,
  input: ProfileInput,
): boolean {
  return (
    profile.summary === input.summary &&
    profile.yearsExperience === input.yearsExperience &&
    profile.skills.length === input.skills.length &&
    profile.skills.every((skill, index) => skill === input.skills[index])
  );
}
