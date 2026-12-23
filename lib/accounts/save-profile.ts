import { and, eq } from "drizzle-orm";
import { profiles, type Profile } from "@/db/profile-schema";
import { savedSearches } from "@/db/saved-search-schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database, Transaction } from "@/db/types";
import { createSearchRun } from "@/lib/matching/create-search-run";
import { hasSameProfileContent } from "./profile-content";
import type { ProfileInput } from "./profile-input";

const NO_PROFILE_VERSION = 0;
const FIRST_PROFILE_VERSION = 1;

export class ProfileVersionConflictError extends Error {}

export type SavedProfile = {
  profile: Profile;
  created: boolean;
  searchRuns: SearchRun[];
};

async function createProfileChangedRuns(
  tx: Transaction,
  profile: Profile,
  now: Date,
): Promise<SearchRun[]> {
  const activeSearches = await tx
    .select({ id: savedSearches.id })
    .from(savedSearches)
    .where(
      and(
        eq(savedSearches.userId, profile.userId),
        eq(savedSearches.status, "active"),
      ),
    )
    .orderBy(savedSearches.createdAt, savedSearches.id);
  const runs: SearchRun[] = [];
  for (const search of activeSearches) {
    const run = await createSearchRun(
      tx,
      {
        savedSearchId: search.id,
        trigger: "profile_changed",
        idempotencyKey: `profile-changed:${search.id}:${profile.version}`,
        profileVersion: profile.version,
      },
      now,
    );
    runs.push(run);
  }
  return runs;
}

async function createProfile(
  tx: Transaction,
  userId: string,
  input: ProfileInput,
  now: Date,
): Promise<Profile> {
  const [profile] = await tx
    .insert(profiles)
    .values({
      userId,
      ...input,
      version: FIRST_PROFILE_VERSION,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: profiles.userId })
    .returning();
  if (!profile) {
    throw new ProfileVersionConflictError("The profile already exists");
  }
  return profile;
}

async function updateProfile(
  tx: Transaction,
  userId: string,
  input: ProfileInput,
  expectedVersion: number,
  now: Date,
): Promise<Profile | null> {
  const [current] = await tx
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .for("update");
  if (current?.version !== expectedVersion) {
    throw new ProfileVersionConflictError("The profile version is stale");
  }
  if (hasSameProfileContent(current, input)) return null;

  const [profile] = await tx
    .update(profiles)
    .set({ ...input, version: current.version + 1, updatedAt: now })
    .where(eq(profiles.userId, userId))
    .returning();
  return profile;
}

export async function saveProfile(
  db: Database,
  userId: string,
  input: ProfileInput,
  expectedVersion: number,
  now: Date,
): Promise<SavedProfile> {
  return db.transaction(async (tx) => {
    const created = expectedVersion === NO_PROFILE_VERSION;
    const changed = created
      ? await createProfile(tx, userId, input, now)
      : await updateProfile(tx, userId, input, expectedVersion, now);
    if (!changed) {
      const [current] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, userId));
      return { profile: current, created, searchRuns: [] };
    }
    const searchRuns = await createProfileChangedRuns(tx, changed, now);
    return { profile: changed, created, searchRuns };
  });
}
