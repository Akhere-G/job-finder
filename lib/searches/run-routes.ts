import { randomUUID } from "node:crypto";
import { databaseUnavailableResponse } from "@/lib/api/database-unavailable";
import { toFieldDetails } from "@/lib/api/field-details";
import { authenticateIdempotentMutation } from "@/lib/api/read-idempotent-mutation";
import { authenticateRequest } from "@/lib/api/read-mutation";
import {
  dataResponse,
  errorResponse,
  rateLimitedResponse,
} from "@/lib/api/respond";
import { createSearchRun } from "@/lib/matching/create-search-run";
import { dispatchCreatedRun, type CreationRouteDeps } from "./creation-route";
import type { RunRouteContext, SearchRouteContext } from "./route-types";
import {
  findRunByIdempotencyKey,
  findRunOf,
  listRunHistory,
  runHistoryQuerySchema,
} from "./run-history";
import { listRunResults } from "./run-results";
import { findOwnedSavedSearch } from "./saved-search-queries";
import {
  toRunHistoryItemResponse,
  toSearchRunResponse,
} from "./saved-search-response";

const OK = 200;
const QUEUED = 202;

export type RunNowLimit =
  { status: "allowed" } | { status: "limited"; retryAfterSeconds: number };

export type RunRouteDeps = CreationRouteDeps & {
  checkRunNowLimit: (userId: string, requestId: string) => Promise<RunNowLimit>;
};

export function createRunHandlers(deps: RunRouteDeps) {
  const { db, now, authenticate, trustedOrigin, checkRunNowLimit } = deps;

  async function POST(
    request: Request,
    context: SearchRouteContext,
  ): Promise<Response> {
    const authenticated = await authenticateIdempotentMutation(request, {
      trustedOrigin,
      authenticate,
    });
    if (!authenticated.ok) return authenticated.response;
    const { requestId, userId, idempotencyKey } = authenticated.caller;
    const { searchId } = await context.params;

    try {
      const found = await findOwnedSavedSearch(db, userId, searchId);
      if (!found) return errorResponse("SEARCH_NOT_FOUND", requestId);

      const runKey = `on-demand:${searchId}:${idempotencyKey}`;
      let searchRun = await findRunByIdempotencyKey(db, searchId, runKey);
      if (!searchRun) {
        if (found.savedSearch.status !== "active") {
          return errorResponse("SEARCH_NOT_ACTIVE", requestId);
        }
        const limit = await checkRunNowLimit(userId, requestId);
        if (limit.status === "limited") {
          return rateLimitedResponse(requestId, limit.retryAfterSeconds);
        }
        searchRun = await createSearchRun(
          db,
          {
            savedSearchId: searchId,
            trigger: "on_demand",
            idempotencyKey: runKey,
          },
          now(),
        );
      }

      const dispatched = await dispatchCreatedRun(
        deps,
        { savedSearch: found.savedSearch, searchRun },
        requestId,
      );
      return dataResponse(
        QUEUED,
        {
          searchRun: toSearchRunResponse(dispatched.searchRun),
          dispatchStatus: dispatched.dispatchStatus,
        },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  async function GET(
    request: Request,
    context: SearchRouteContext,
  ): Promise<Response> {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;
    const { searchId } = await context.params;

    try {
      const found = await findOwnedSavedSearch(db, user.id, searchId);
      if (!found) return errorResponse("SEARCH_NOT_FOUND", requestId);

      const query = runHistoryQuerySchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      );
      if (!query.success) {
        return errorResponse(
          "INVALID_FIELD",
          requestId,
          toFieldDetails(query.error),
        );
      }

      const { runs, nextCursor } = await listRunHistory(
        db,
        searchId,
        query.data,
      );
      return dataResponse(
        OK,
        {
          runs: runs.map((run) =>
            toRunHistoryItemResponse(
              run,
              run.id === found.savedSearch.latestSearchRunId,
            ),
          ),
          nextCursor,
        },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  return { POST, GET };
}

export function createRunDetailHandler({
  db,
  authenticate,
}: CreationRouteDeps) {
  return async function getRun(
    _request: Request,
    context: RunRouteContext,
  ): Promise<Response> {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;
    const { searchId, runId } = await context.params;

    try {
      const found = await findOwnedSavedSearch(db, user.id, searchId);
      if (!found) return errorResponse("SEARCH_NOT_FOUND", requestId);

      const run = await findRunOf(db, searchId, runId);
      if (!run) return errorResponse("SEARCH_RUN_NOT_FOUND", requestId);

      return dataResponse(
        OK,
        {
          id: run.id,
          status: run.status,
          trigger: run.trigger,
          criteriaVersion: run.criteriaVersion,
          criteria: run.criteriaSnapshot,
          requestedAt: run.requestedAt.toISOString(),
          completedAt: run.completedAt?.toISOString() ?? null,
          isLatest: run.id === found.savedSearch.latestSearchRunId,
          partialCoverage: run.partialCoverage,
          results: await listRunResults(db, user.id, run),
        },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  };
}
