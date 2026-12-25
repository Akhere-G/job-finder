import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { savedSearches } from "@/db/schema";
import type { SavedSearch } from "@/db/saved-search-schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { Transaction } from "@/db/types";
import { canonicaliseCriteria } from "@/lib/domain/canonicalise-criteria";
import { toSearchCriteria } from "@/lib/domain/to-search-criteria";
import {
  createSearchRun,
  SavedSearchNotFoundError,
} from "@/lib/matching/create-search-run";
import { criteriaHash } from "./criteria-hash";
import { isUuid } from "./saved-search-queries";
import type { SavedSearchChange } from "./saved-search-input";

export class CriteriaVersionConflictError extends Error {}

export type UpdatedSavedSearch = {
  savedSearch: SavedSearch;
  searchRun: SearchRun | null;
};

type SearchRunTrigger = SearchRun["trigger"];

async function lockOwnedSavedSearch(
  tx: Transaction,
  userId: string,
  searchId: string,
): Promise<SavedSearch> {
  const [savedSearch] = isUuid(searchId)
    ? await tx
        .select()
        .from(savedSearches)
        .where(
          and(eq(savedSearches.id, searchId), eq(savedSearches.userId, userId)),
        )
        .for("update")
    : [];
  if (!savedSearch)
    throw new SavedSearchNotFoundError("Saved search not found");
  return savedSearch;
}

function planCriteriaChange(
  current: SavedSearch,
  { criteria, expectedCriteriaVersion }: SavedSearchChange,
) {
  if (!criteria) return;
  if (expectedCriteriaVersion !== current.criteriaVersion) {
    throw new CriteriaVersionConflictError("Criteria version is stale");
  }

  const canonical = canonicaliseCriteria(criteria);
  const hash = criteriaHash(canonical);
  const storedHash = criteriaHash(
    canonicaliseCriteria(toSearchCriteria(current.criteria)),
  );
  if (hash === storedHash) return;
  return {
    criteria: canonical,
    criteriaHash: hash,
    criteriaVersion: current.criteriaVersion + 1,
  };
}

function runTriggerFor(
  previous: SavedSearch,
  updated: SavedSearch,
): SearchRunTrigger | undefined {
  if (updated.status !== "active") return;
  if (updated.criteriaVersion !== previous.criteriaVersion) {
    return "criteria_changed";
  }
  if (previous.status !== "active") return "on_demand";
}

function runIdempotencyKey(
  trigger: SearchRunTrigger,
  savedSearch: SavedSearch,
): string {
  if (trigger === "criteria_changed") {
    return `criteria-changed:${savedSearch.id}:${savedSearch.criteriaVersion}`;
  }
  return `resume:${savedSearch.id}:${randomUUID()}`;
}

export async function updateSavedSearch(
  tx: Transaction,
  userId: string,
  searchId: string,
  change: SavedSearchChange,
  now: Date,
): Promise<UpdatedSavedSearch> {
  const current = await lockOwnedSavedSearch(tx, userId, searchId);
  const criteriaChange = planCriteriaChange(current, change);

  const [savedSearch] = await tx
    .update(savedSearches)
    .set({
      name: change.name,
      status: change.status,
      alertsEnabled: change.alertsEnabled,
      ...criteriaChange,
      updatedAt: now,
    })
    .where(eq(savedSearches.id, current.id))
    .returning();

  const trigger = runTriggerFor(current, savedSearch);
  if (!trigger) return { savedSearch, searchRun: null };

  const searchRun = await createSearchRun(
    tx,
    {
      savedSearchId: savedSearch.id,
      trigger,
      idempotencyKey: runIdempotencyKey(trigger, savedSearch),
    },
    now,
  );
  return { savedSearch, searchRun };
}
