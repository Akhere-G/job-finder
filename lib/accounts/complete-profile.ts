import { isNull, sql } from "drizzle-orm";
import { profiles } from "@/db/profile-schema";
import type { Transaction } from "@/db/types";
import type { ProfileInput } from "./profile-input";

export class OnboardingCompleteError extends Error {}

const PROFILE_CONTENT_CHANGED = sql`(${profiles.summary}, ${profiles.skills}, ${profiles.yearsExperience})
  IS DISTINCT FROM (excluded.summary, excluded.skills, excluded.years_experience)`;

export async function completeProfile(
  tx: Transaction,
  userId: string,
  { summary, skills, yearsExperience }: ProfileInput,
  now: Date,
): Promise<number> {
  const completed = await tx
    .insert(profiles)
    .values({ userId, summary, skills, yearsExperience, onboardedAt: now })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: {
        summary,
        skills,
        yearsExperience,
        onboardedAt: now,
        updatedAt: now,
        version: sql`CASE WHEN ${PROFILE_CONTENT_CHANGED}
          THEN ${profiles.version} + 1 ELSE ${profiles.version} END`,
      },
      setWhere: isNull(profiles.onboardedAt),
    })
    .returning({ version: profiles.version });
  if (completed.length === 0) {
    throw new OnboardingCompleteError("Onboarding is already complete");
  }
  return completed[0].version;
}
