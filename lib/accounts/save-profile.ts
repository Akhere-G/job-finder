import { and, eq, isNull } from "drizzle-orm";
import {
  profileExperiences,
  profileProjects,
  profiles,
  type Profile,
} from "@/db/profile-schema";
import type { Database, Transaction } from "@/db/types";
import {
  MAX_PROFILE_YEARS_EXPERIENCE,
  PROFILE_PAY_CURRENCIES,
} from "@/lib/domain/profile-limits";
import {
  deriveProfileExperience,
  preferenceColumns,
  sameProfileDetails,
  toDatabaseWorkModes,
  toFirstOfMonth,
} from "./profile-details";
import type { ProfileDetails } from "./profile-details-input";
import {
  readProfileDetails,
  type StoredProfileDetails,
} from "./read-profile-details";

const NO_PROFILE_VERSION = 0;
const FIRST_PROFILE_VERSION = 1;
const [PAY_CURRENCY] = PROFILE_PAY_CURRENCIES;

export class ProfileVersionConflictError extends Error {}

export type SavedProfile = {
  profile: StoredProfileDetails;
  created: boolean;
};

function profileColumns(details: ProfileDetails, now: Date) {
  const derived = deriveProfileExperience(details, now);
  return {
    summary: details.summary,
    yearsExperience: Math.min(derived.totalYears, MAX_PROFILE_YEARS_EXPERIENCE),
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
  };
}

async function replaceEntries(
  tx: Transaction,
  userId: string,
  details: ProfileDetails,
  now: Date,
): Promise<void> {
  await tx
    .delete(profileExperiences)
    .where(eq(profileExperiences.userId, userId));
  await tx.delete(profileProjects).where(eq(profileProjects.userId, userId));
  if (details.experiences.length > 0) {
    await tx.insert(profileExperiences).values(
      details.experiences.map((experience, position) => ({
        userId,
        title: experience.title,
        company: experience.company,
        description: experience.description,
        startMonth: toFirstOfMonth(experience.startMonth),
        endMonth:
          experience.endMonth === null
            ? null
            : toFirstOfMonth(experience.endMonth),
        isCurrent: experience.endMonth === null,
        skills: experience.skills,
        position,
        createdAt: now,
        updatedAt: now,
      })),
    );
  }
  if (details.projects.length > 0) {
    await tx.insert(profileProjects).values(
      details.projects.map((project, position) => ({
        userId,
        ...project,
        position,
        createdAt: now,
        updatedAt: now,
      })),
    );
  }
}

async function createProfile(
  tx: Transaction,
  userId: string,
  details: ProfileDetails,
  now: Date,
): Promise<Profile> {
  const [profile] = await tx
    .insert(profiles)
    .values({
      userId,
      ...profileColumns(details, now),
      version: FIRST_PROFILE_VERSION,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: profiles.userId })
    .returning();
  if (!profile) {
    throw new ProfileVersionConflictError("The profile already exists");
  }
  await replaceEntries(tx, userId, details, now);
  return profile;
}

async function updateProfile(
  tx: Transaction,
  userId: string,
  details: ProfileDetails,
  expectedVersion: number,
  now: Date,
): Promise<Profile | null> {
  const current = await readProfileDetails(tx, userId, { lock: true });
  if (current?.profile.version !== expectedVersion) {
    throw new ProfileVersionConflictError("The profile version is stale");
  }
  if (sameProfileDetails(current, details)) return null;

  const [profile] = await tx
    .update(profiles)
    .set({
      ...profileColumns(details, now),
      version: current.profile.version + 1,
      updatedAt: now,
    })
    .where(eq(profiles.userId, userId))
    .returning();
  await replaceEntries(tx, userId, details, now);
  return profile;
}

async function markOnboarded(
  tx: Transaction,
  userId: string,
  now: Date,
): Promise<void> {
  await tx
    .update(profiles)
    .set({ onboardedAt: now })
    .where(and(eq(profiles.userId, userId), isNull(profiles.onboardedAt)));
}

export type SaveProfileOptions = { completeOnboarding: boolean };

export async function saveProfile(
  db: Database,
  userId: string,
  details: ProfileDetails,
  expectedVersion: number,
  now: Date,
  { completeOnboarding }: SaveProfileOptions = { completeOnboarding: false },
): Promise<SavedProfile> {
  return db.transaction(async (tx) => {
    const created = expectedVersion === NO_PROFILE_VERSION;
    if (created) await createProfile(tx, userId, details, now);
    else await updateProfile(tx, userId, details, expectedVersion, now);
    if (completeOnboarding) await markOnboarded(tx, userId, now);
    const stored = await readProfileDetails(tx, userId);
    if (!stored) throw new ProfileVersionConflictError("The profile is gone");
    return { profile: stored, created };
  });
}
