import { eq } from "drizzle-orm";
import { savedSearches, searchRuns } from "@/db/schema";
import { databaseUnavailableResponse } from "@/lib/api/database-unavailable";
import { logApiFailure } from "@/lib/api/log-failure";
import type { Authenticate } from "@/lib/api/read-mutation";
import { errorResponse } from "@/lib/api/respond";
import {
  executeSearchRun,
  type ExecuteSearchRunDeps,
} from "@/lib/matching/execute-search-run";
import {
  IdempotencyKeyReusedError,
  type CreatedSavedSearch,
} from "./create-saved-search";

export type CreationRouteDeps = Pick<
  ExecuteSearchRunDeps,
  "db" | "adapters" | "now"
> & {
  authenticate: Authenticate;
  trustedOrigin: string;
};

export async function runCreatedSearch(
  deps: CreationRouteDeps,
  { savedSearch, searchRun }: CreatedSavedSearch,
  requestId: string,
): Promise<CreatedSavedSearch> {
  const { db, adapters, now } = deps;
  try {
    await executeSearchRun({ db, adapters, now }, searchRun.id);
  } catch (error) {
    logApiFailure("SEARCH_RUN_EXECUTION_FAILED", requestId, error);
  }

  const [currentSavedSearch] = await db
    .select()
    .from(savedSearches)
    .where(eq(savedSearches.id, savedSearch.id));
  const [currentRun] = await db
    .select()
    .from(searchRuns)
    .where(eq(searchRuns.id, searchRun.id));
  return { savedSearch: currentSavedSearch, searchRun: currentRun };
}

export function creationFailureResponse(
  error: unknown,
  requestId: string,
): Response {
  if (error instanceof IdempotencyKeyReusedError) {
    return errorResponse("IDEMPOTENCY_KEY_REUSED", requestId);
  }
  return databaseUnavailableResponse(error, requestId);
}
