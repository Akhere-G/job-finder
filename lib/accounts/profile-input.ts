import * as z from "zod";
import {
  MAX_PROFILE_SKILL_LENGTH,
  MAX_PROFILE_SKILLS,
  MAX_PROFILE_SUMMARY_LENGTH,
  MAX_PROFILE_YEARS_EXPERIENCE,
} from "@/lib/domain/profile-limits";

const experienceError = `Enter a whole number from 0 to ${MAX_PROFILE_YEARS_EXPERIENCE}.`;
const NUL_CHARACTER = "\u0000";
export const nulError = "Remove the null character.";

export function hasNoNulCharacter(value: string): boolean {
  return !value.includes(NUL_CHARACTER);
}

export function dedupeIgnoringCase(skills: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const skill of skills) {
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(skill);
  }
  return unique;
}

export const profileSummarySchema = z
  .string()
  .trim()
  .max(
    MAX_PROFILE_SUMMARY_LENGTH,
    `Summary must be ${MAX_PROFILE_SUMMARY_LENGTH} characters or fewer.`,
  )
  .refine(hasNoNulCharacter, nulError)
  .transform((value) => value || null);

export const profileSkillSchema = z
  .string()
  .trim()
  .min(1, "Enter a skill.")
  .max(
    MAX_PROFILE_SKILL_LENGTH,
    `Each skill must be ${MAX_PROFILE_SKILL_LENGTH} characters or fewer.`,
  )
  .refine(hasNoNulCharacter, nulError);

export const profileInputSchema = z.strictObject({
  summary: profileSummarySchema.nullable().default(null),
  skills: z
    .array(profileSkillSchema)
    .max(MAX_PROFILE_SKILLS, `Enter up to ${MAX_PROFILE_SKILLS} skills.`)
    .transform(dedupeIgnoringCase),
  yearsExperience: z
    .number({ error: experienceError })
    .int(experienceError)
    .min(0, experienceError)
    .max(MAX_PROFILE_YEARS_EXPERIENCE, experienceError)
    .nullable()
    .default(null),
});

export type ProfileInput = z.output<typeof profileInputSchema>;
