import { eq } from "drizzle-orm";
import { savedSearches, searchRuns } from "@/db/schema";
import type { Database } from "@/db/types";
import { databaseUnavailableResponse } from "@/lib/api/database-unavailable";
import { logApiFailure } from "@/lib/api/log-failure";
import type { Authenticate } from "@/lib/api/read-mutation";
import { errorResponse } from "@/lib/api/respond";
import type { SearchRun } from "@/db/search-run-schema";
import {
  IdempotencyKeyReusedError,
  type CreatedSavedSearch,
} from "./create-saved-search";

export type DispatchSearchRun = (searchRunId: string) => Promise<void>;

export type DispatchStatus = "sent" | "pending";

export type CreationRouteDeps = {
  db: Database;
  now: () => Date;
  dispatchSearchRun: DispatchSearchRun;
  authenticate: Authenticate;
  trustedOrigin: string;
};

export type DispatchedSearch = CreatedSavedSearch & {
  dispatchStatus: DispatchStatus;
};

export async function dispatchPendingRun(
  dispatchSearchRun: DispatchSearchRun,
  searchRun: SearchRun,
  requestId: string,
): Promise<DispatchStatus> {
  if (searchRun.status !== "pending") return "sent";
  try {
    await dispatchSearchRun(searchRun.id);
    return "sent";
  } catch (error) {
    logApiFailure("SEARCH_RUN_DISPATCH_FAILED", requestId, error);
    return "pending";
  }
}

export async function dispatchCreatedRun(
  { db, dispatchSearchRun }: CreationRouteDeps,
  { savedSearch, searchRun }: CreatedSavedSearch,
  requestId: string,
): Promise<DispatchedSearch> {
  const dispatchStatus = await dispatchPendingRun(
    dispatchSearchRun,
    searchRun,
    requestId,
  );

  const [currentSavedSearch] = await db
    .select()
    .from(savedSearches)
    .where(eq(savedSearches.id, savedSearch.id));
  const [currentRun] = await db
    .select()
    .from(searchRuns)
    .where(eq(searchRuns.id, searchRun.id));
  return {
    savedSearch: currentSavedSearch,
    searchRun: currentRun,
    dispatchStatus,
  };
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
