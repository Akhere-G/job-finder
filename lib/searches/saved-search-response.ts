import type { SavedSearch } from "@/db/saved-search-schema";
import type { SearchRun } from "@/db/search-run-schema";

export function toSavedSearchResponse(savedSearch: SavedSearch) {
  return {
    id: savedSearch.id,
    name: savedSearch.name,
    status: savedSearch.status,
    criteria: savedSearch.criteria,
    criteriaHash: savedSearch.criteriaHash,
    criteriaVersion: savedSearch.criteriaVersion,
    alertsEnabled: savedSearch.alertsEnabled,
    createdAt: savedSearch.createdAt.toISOString(),
    updatedAt: savedSearch.updatedAt.toISOString(),
  };
}

export function toSearchRunResponse(searchRun: SearchRun) {
  return {
    id: searchRun.id,
    status: searchRun.status,
    trigger: searchRun.trigger,
    criteriaVersion: searchRun.criteriaVersion,
    requestedAt: searchRun.requestedAt.toISOString(),
    completedAt: searchRun.completedAt?.toISOString() ?? null,
    resultCount: searchRun.resultCount,
    partialCoverage: searchRun.partialCoverage,
    errorCode: searchRun.errorCode,
  };
}
