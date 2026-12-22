import { and, eq, sql } from "drizzle-orm";
import { profiles } from "../../../db/profile-schema";
import { savedSearches } from "../../../db/saved-search-schema";
import { canonicaliseCriteria } from "../../../lib/domain/canonicalise-criteria";
import { EMBEDDING_MODEL_ID } from "../../../lib/embeddings/embedding-model";
import {
  buildProfileEmbeddingText,
  buildSearchEmbeddingText,
  hashEmbeddingText,
} from "../../../lib/embeddings/embedding-text";
import { hasValidEmbedding } from "../../../lib/embeddings/valid-embedding";
import { accountFactories } from "../db/account-factories";
import { testDb } from "../db";
import { insertRun } from "../db/search-run-fixtures";

export const USER_NAME = "Jane Marie Doe";
export const USER_EMAIL = "jdoe42@work.example";
export const EMAIL_LOCAL_PART = "jdoe42";
export const PHONE_NUMBER = "+44 7700 900123";
export const PROFILE_SUMMARY = `Jane built payment APIs. Marie Doe led the team. Reach me at ${USER_EMAIL} or ${PHONE_NUMBER}, Slack handle ${EMAIL_LOCAL_PART}.`;
export const CHANGED_PROFILE_SUMMARY = "Rebuilt the search platform.";
export const PROFILE_SKILLS = ["TypeScript", "PostgreSQL"];
export const PROFILE_YEARS_EXPERIENCE = 6;
export const FOREIGN_HASH = "c".repeat(64);

const NAME_PARTS = ["Jane", "Marie", "Doe"];
const KNOWN_NAMES = [USER_NAME, ...NAME_PARTS, USER_EMAIL, EMAIL_LOCAL_PART];
const CURRENT_VERSION = 1;

export const SEARCH_CRITERIA = canonicaliseCriteria({
  roles: ["backend engineer"],
  location: "london",
  workMode: "remote",
  skills: [EMAIL_LOCAL_PART, "typescript"],
  yearsExperience: 4,
});

export const EDITED_SEARCH_CRITERIA = canonicaliseCriteria({
  roles: ["platform engineer"],
  location: "london",
  workMode: "remote",
  skills: ["go"],
});

const accounts = accountFactories(testDb);

type AccountOptions = {
  email?: string;
  withProfile?: boolean;
  criteriaVersion?: number;
  runCriteriaVersion?: number;
};

export function profileTextOf(input: {
  summary: string | null;
  skills: readonly string[];
  yearsExperience: number | null;
}): string {
  return buildProfileEmbeddingText(input, { knownNames: KNOWN_NAMES });
}

export function searchTextOf(criteria: {
  roles: readonly string[];
  skills: readonly string[];
  yearsExperience: number | null;
}): string {
  return buildSearchEmbeddingText(criteria, { knownNames: KNOWN_NAMES });
}

export const INITIAL_PROFILE_TEXT = profileTextOf({
  summary: PROFILE_SUMMARY,
  skills: PROFILE_SKILLS,
  yearsExperience: PROFILE_YEARS_EXPERIENCE,
});

export const INITIAL_SEARCH_TEXT = searchTextOf(SEARCH_CRITERIA);

export const EDITED_SEARCH_TEXT = searchTextOf(EDITED_SEARCH_CRITERIA);

export const CHANGED_PROFILE_TEXT = profileTextOf({
  summary: CHANGED_PROFILE_SUMMARY,
  skills: PROFILE_SKILLS,
  yearsExperience: PROFILE_YEARS_EXPERIENCE,
});

export function hashOf(text: string): string {
  return hashEmbeddingText(text);
}

export async function createAccountWithSearch(options: AccountOptions = {}) {
  const user = await accounts.users.create({
    name: USER_NAME,
    email: options.email ?? USER_EMAIL,
  });
  if (!user.id) throw new Error("User was not created");
  if (options.withProfile !== false) {
    await accounts.profiles.create({
      userId: user.id,
      summary: PROFILE_SUMMARY,
      skills: PROFILE_SKILLS,
      yearsExperience: PROFILE_YEARS_EXPERIENCE,
    });
  }
  const savedSearch = await accounts.savedSearches.create({
    userId: user.id,
    criteria: SEARCH_CRITERIA,
    criteriaVersion: options.criteriaVersion ?? CURRENT_VERSION,
  });
  if (!savedSearch.id) throw new Error("Saved search was not created");
  const run = await insertRun(savedSearch.id, {
    criteriaVersion: options.runCriteriaVersion ?? CURRENT_VERSION,
    criteriaSnapshot: SEARCH_CRITERIA,
  });
  return { userId: user.id, savedSearchId: savedSearch.id, run };
}

export async function changeProfileSummary(userId: string, summary: string) {
  await testDb
    .update(profiles)
    .set({ summary, version: sql`${profiles.version} + 1` })
    .where(eq(profiles.userId, userId));
}

export async function clearProfileContent(userId: string) {
  await testDb
    .update(profiles)
    .set({
      summary: null,
      skills: [],
      yearsExperience: null,
      version: sql`${profiles.version} + 1`,
    })
    .where(eq(profiles.userId, userId));
}

export async function profileReadsValid(userId: string): Promise<boolean> {
  const rows = await testDb
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(
      and(
        eq(profiles.userId, userId),
        hasValidEmbedding(profiles, EMBEDDING_MODEL_ID),
      ),
    );
  return rows.length === 1;
}

export async function searchReadsValid(
  savedSearchId: string,
): Promise<boolean> {
  const rows = await testDb
    .select({ id: savedSearches.id })
    .from(savedSearches)
    .where(
      and(
        eq(savedSearches.id, savedSearchId),
        hasValidEmbedding(savedSearches, EMBEDDING_MODEL_ID),
      ),
    );
  return rows.length === 1;
}

export async function editSearchCriteria(
  savedSearchId: string,
  criteriaVersion: number,
) {
  await testDb
    .update(savedSearches)
    .set({ criteria: EDITED_SEARCH_CRITERIA, criteriaVersion })
    .where(eq(savedSearches.id, savedSearchId));
  return insertRun(savedSearchId, {
    criteriaVersion,
    criteriaSnapshot: EDITED_SEARCH_CRITERIA,
  });
}

export async function findProfile(userId: string) {
  const profile = await testDb.query.profiles.findFirst({
    where: { userId },
  });
  if (!profile) throw new Error("Profile not found");
  return profile;
}
