import { and, eq } from "drizzle-orm";
import {
  profileExperiences,
  profileProjects,
  profiles,
  type Profile,
} from "@/db/profile-schema";
import { savedSearches } from "@/db/saved-search-schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Database, Transaction } from "@/db/types";
import { createSearchRun } from "@/lib/matching/create-search-run";
import {
  MAX_PROFILE_YEARS_EXPERIENCE,
  PROFILE_PAY_CURRENCIES,
} from "@/lib/domain/profile-limits";
import {
  deriveProfileExperience,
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
    workModes: toDatabaseWorkModes(details.workModes),
    extraSkills: details.extraSkills,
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

export async function saveProfile(
  db: Database,
  userId: string,
  details: ProfileDetails,
  expectedVersion: number,
  now: Date,
): Promise<SavedProfile> {
  return db.transaction(async (tx) => {
    const created = expectedVersion === NO_PROFILE_VERSION;
    const changed = created
      ? await createProfile(tx, userId, details, now)
      : await updateProfile(tx, userId, details, expectedVersion, now);
    const searchRuns = changed
      ? await createProfileChangedRuns(tx, changed, now)
      : [];
    const stored = await readProfileDetails(tx, userId);
    if (!stored) throw new ProfileVersionConflictError("The profile is gone");
    return { profile: stored, created, searchRuns };
  });
}
