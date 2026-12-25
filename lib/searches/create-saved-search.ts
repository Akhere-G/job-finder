import { eq, sql } from "drizzle-orm";
import { savedSearches, searchRuns } from "@/db/schema";
import type { SavedSearch } from "@/db/saved-search-schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Transaction } from "@/db/types";
import {
  canonicaliseCriteria,
  type CanonicalCriteria,
} from "@/lib/domain/canonicalise-criteria";
import { defaultSavedSearchName } from "@/lib/domain/default-saved-search-name";
import { toSearchCriteria } from "@/lib/domain/to-search-criteria";
import { createSearchRun } from "@/lib/matching/create-search-run";
import type { SearchCriteria } from "@/lib/search/criteria";
import { locationLabels } from "@/lib/search/search-field-options";
import { criteriaHash } from "./criteria-hash";

type CreationOperation = "onboarding" | "create-search";

export type NewSavedSearch = {
  userId: string;
  name?: string;
  criteria: SearchCriteria;
  idempotencyKey: string;
};

export type CreatedSavedSearch = {
  savedSearch: SavedSearch;
  searchRun: SearchRun;
};

export class IdempotencyKeyReusedError extends Error {}

export function creationIdempotencyKey(
  operation: CreationOperation,
  userId: string,
  clientKey: string,
): string {
  return `${operation}:${userId}:${clientKey}`;
}

function nameFor(criteria: SearchCriteria): string {
  const location =
    criteria.location === "uk" ? "the UK" : locationLabels[criteria.location];
  return defaultSavedSearchName({
    roles: criteria.roles.map((role) => role.title),
    location,
  });
}

async function lockIdempotencyKey(
  tx: Transaction,
  idempotencyKey: string,
): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${idempotencyKey}, 0))`,
  );
}

async function findCreation(
  tx: Transaction,
  idempotencyKey: string,
): Promise<CreatedSavedSearch | undefined> {
  const [created] = await tx
    .select({ savedSearch: savedSearches, searchRun: searchRuns })
    .from(searchRuns)
    .innerJoin(savedSearches, eq(savedSearches.id, searchRuns.savedSearchId))
    .where(eq(searchRuns.idempotencyKey, idempotencyKey));
  return created;
}

function isSameRequest(
  { savedSearch, searchRun }: CreatedSavedSearch,
  { name, criteria }: NewSavedSearch,
): boolean {
  if (name !== undefined && name !== savedSearch.name) return false;
  const firstCriteria = canonicaliseCriteria(
    toSearchCriteria(searchRun.criteriaSnapshot),
  );
  return (
    criteriaHash(canonicaliseCriteria(criteria)) === criteriaHash(firstCriteria)
  );
}

export async function findPriorCreation(
  tx: Transaction,
  search: NewSavedSearch,
): Promise<CreatedSavedSearch | undefined> {
  await lockIdempotencyKey(tx, search.idempotencyKey);
  const prior = await findCreation(tx, search.idempotencyKey);
  if (!prior) return;

  if (!isSameRequest(prior, search)) {
    throw new IdempotencyKeyReusedError(
      "Idempotency key was used with a different request",
    );
  }
  return prior;
}

async function insertSavedSearch(
  tx: Transaction,
  { userId, name, criteria }: NewSavedSearch,
  canonical: CanonicalCriteria,
): Promise<SavedSearch> {
  const [savedSearch] = await tx
    .insert(savedSearches)
    .values({
      userId,
      name: name ?? nameFor(criteria),
      criteria: canonical,
      criteriaHash: criteriaHash(canonical),
    })
    .returning();
  return savedSearch;
}

export async function createSavedSearchWithFirstRun(
  tx: Transaction,
  search: NewSavedSearch,
  now: Date,
): Promise<CreatedSavedSearch> {
  const canonical = canonicaliseCriteria(search.criteria);
  const savedSearch = await insertSavedSearch(tx, search, canonical);
  const searchRun = await createSearchRun(
    tx,
    {
      savedSearchId: savedSearch.id,
      trigger: "created",
      idempotencyKey: search.idempotencyKey,
    },
    now,
  );
  return { savedSearch, searchRun };
}

export async function createSavedSearchOnce(
  tx: Transaction,
  search: NewSavedSearch,
  now: Date,
): Promise<CreatedSavedSearch & { replayed: boolean }> {
  const prior = await findPriorCreation(tx, search);
  if (prior) return { ...prior, replayed: true };
  return {
    ...(await createSavedSearchWithFirstRun(tx, search, now)),
    replayed: false,
  };
}
