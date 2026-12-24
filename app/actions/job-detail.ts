import { db } from "@/db/client";
import type { SearchCriteria } from "@/lib/search/criteria";
import { loadJobDetailForSearch } from "@/lib/search/job-detail-for-search";

export async function loadJobDetailForSearchAction(
  jobId: string,
  criteria: SearchCriteria | null,
) {
  return loadJobDetailForSearch(db, jobId, criteria, {
    now: () => new Date(),
  });
}
