import type { SavedSearch } from "@/db/saved-search-schema";
import type { SearchRun } from "@/db/search-run-schema";
import type { SavedSearchWithLatestRun } from "./saved-search-queries";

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

export function toSavedSearchWithLatestRunResponse({
  savedSearch,
  latestRun,
}: SavedSearchWithLatestRun) {
  return {
    ...toSavedSearchResponse(savedSearch),
    latestRun: latestRun && {
      id: latestRun.id,
      status: latestRun.status,
      completedAt: latestRun.completedAt?.toISOString() ?? null,
      resultCount: latestRun.resultCount,
      partialCoverage: latestRun.partialCoverage,
    },
  };
}

function toRunSummary(searchRun: SearchRun) {
  return {
    id: searchRun.id,
    status: searchRun.status,
    trigger: searchRun.trigger,
    criteriaVersion: searchRun.criteriaVersion,
    requestedAt: searchRun.requestedAt.toISOString(),
    completedAt: searchRun.completedAt?.toISOString() ?? null,
    resultCount: searchRun.resultCount,
    partialCoverage: searchRun.partialCoverage,
  };
}

export function toSearchRunResponse(searchRun: SearchRun) {
  return { ...toRunSummary(searchRun), errorCode: searchRun.errorCode };
}

export function toRunHistoryItemResponse(
  searchRun: SearchRun,
  isLatest: boolean,
) {
  return { ...toRunSummary(searchRun), isLatest };
}
