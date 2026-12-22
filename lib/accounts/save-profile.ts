import { eq } from "drizzle-orm";
import { profiles, type Profile } from "@/db/profile-schema";
import type { Database } from "@/db/types";
import { hasSameProfileContent } from "./profile-content";
import type { ProfileInput } from "./profile-input";

const NO_PROFILE_VERSION = 0;
const FIRST_PROFILE_VERSION = 1;

export class ProfileVersionConflictError extends Error {}

export type SavedProfile = { profile: Profile; created: boolean };

async function createProfile(
  db: Database,
  userId: string,
  input: ProfileInput,
  now: Date,
): Promise<SavedProfile> {
  const [profile] = await db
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
  return { profile, created: true };
}

export async function saveProfile(
  db: Database,
  userId: string,
  input: ProfileInput,
  expectedVersion: number,
  now: Date,
): Promise<SavedProfile> {
  if (expectedVersion === NO_PROFILE_VERSION) {
    return createProfile(db, userId, input, now);
  }

  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (current?.version !== expectedVersion) {
      throw new ProfileVersionConflictError("The profile version is stale");
    }
    if (hasSameProfileContent(current, input)) {
      return { profile: current, created: false };
    }

    const [profile] = await tx
      .update(profiles)
      .set({ ...input, version: current.version + 1, updatedAt: now })
      .where(eq(profiles.userId, userId))
      .returning();
    return { profile, created: false };
  });
}
