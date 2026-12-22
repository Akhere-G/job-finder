import type { SearchRun } from "@/db/search-run-schema";
import { toSearchCriteria } from "@/lib/domain/to-search-criteria";
import type { SearchCriteria } from "@/lib/search/criteria";

export type RunSummary = {
  status: SearchRun["status"];
  completedAt: string | null;
  resultCount: number | null;
  partialCoverage: boolean;
};

export function toRunSummary(run: SearchRun): RunSummary {
  return {
    status: run.status,
    completedAt: run.completedAt?.toISOString() ?? null,
    resultCount: run.resultCount,
    partialCoverage: run.partialCoverage,
  };
}

export function criteriaOf(stored: unknown): SearchCriteria {
  return toSearchCriteria(stored);
}
