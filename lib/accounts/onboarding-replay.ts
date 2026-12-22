import { eq } from "drizzle-orm";
import { profiles } from "@/db/profile-schema";
import { searchRuns, type SearchRun } from "@/db/search-run-schema";
import type { Transaction } from "@/db/types";
import { IdempotencyKeyReusedError } from "@/lib/searches/create-saved-search";
import { hasSameProfileContent } from "./profile-content";
import type { ProfileInput } from "./profile-input";

export async function recordOnboardingProfileVersion(
  tx: Transaction,
  searchRunId: string,
  profileVersion: number,
): Promise<void> {
  await tx
    .update(searchRuns)
    .set({ profileVersion })
    .where(eq(searchRuns.id, searchRunId));
}

export async function assertSameOnboardingProfile(
  tx: Transaction,
  userId: string,
  { profileVersion }: Pick<SearchRun, "profileVersion">,
  requested: ProfileInput,
): Promise<void> {
  const [profile] = await tx
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!profile || profile.version !== profileVersion) return;

  if (!hasSameProfileContent(profile, requested)) {
    throw new IdempotencyKeyReusedError(
      "Idempotency key was used with a different profile",
    );
  }
}
