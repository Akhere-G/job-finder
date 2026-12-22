import { randomUUID } from "node:crypto";
import { databaseUnavailableResponse } from "@/lib/api/database-unavailable";
import {
  authenticateMutation,
  authenticateRequest,
  readMutation,
} from "@/lib/api/read-mutation";
import { dataResponse, errorResponse } from "@/lib/api/respond";
import { SavedSearchNotFoundError } from "@/lib/matching/create-search-run";
import { runCreatedSearch, type CreationRouteDeps } from "./creation-route";
import type { RouteHandler, SearchRouteContext } from "./route-types";
import { updateSavedSearchSchema } from "./saved-search-input";
import {
  deleteOwnedSavedSearch,
  findOwnedSavedSearch,
  listOwnedSavedSearches,
} from "./saved-search-queries";
import {
  toSavedSearchWithLatestRunResponse,
  toSearchRunResponse,
} from "./saved-search-response";
import {
  CriteriaVersionConflictError,
  updateSavedSearch,
} from "./update-saved-search";

const OK = 200;

export function createListSavedSearchesHandler({
  db,
  authenticate,
}: CreationRouteDeps) {
  const GET: RouteHandler = async () => {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;

    try {
      const found = await listOwnedSavedSearches(db, user.id);
      return dataResponse(
        OK,
        { savedSearches: found.map(toSavedSearchWithLatestRunResponse) },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  };
  return GET;
}

export function createSavedSearchHandlers(deps: CreationRouteDeps) {
  const { db, now, authenticate, trustedOrigin } = deps;

  async function GET(
    _request: Request,
    context: SearchRouteContext,
  ): Promise<Response> {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;
    const { searchId } = await context.params;

    try {
      const found = await findOwnedSavedSearch(db, user.id, searchId);
      if (!found) return errorResponse("SEARCH_NOT_FOUND", requestId);
      return dataResponse(
        OK,
        { savedSearch: toSavedSearchWithLatestRunResponse(found) },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  async function PATCH(
    request: Request,
    context: SearchRouteContext,
  ): Promise<Response> {
    const read = await readMutation(request, {
      schema: updateSavedSearchSchema,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const { requestId, userId, body } = read.mutation;
    const { searchId } = await context.params;

    try {
      const updated = await db.transaction((tx) =>
        updateSavedSearch(tx, userId, searchId, body, now()),
      );
      const searchRun = updated.searchRun
        ? (
            await runCreatedSearch(
              deps,
              {
                savedSearch: updated.savedSearch,
                searchRun: updated.searchRun,
              },
              requestId,
            )
          ).searchRun
        : null;
      const found = await findOwnedSavedSearch(db, userId, searchId);
      if (!found) return errorResponse("SEARCH_NOT_FOUND", requestId);
      return dataResponse(
        OK,
        {
          savedSearch: toSavedSearchWithLatestRunResponse(found),
          searchRun: searchRun && toSearchRunResponse(searchRun),
        },
        requestId,
      );
    } catch (error) {
      if (error instanceof SavedSearchNotFoundError) {
        return errorResponse("SEARCH_NOT_FOUND", requestId);
      }
      if (error instanceof CriteriaVersionConflictError) {
        return errorResponse("CRITERIA_VERSION_CONFLICT", requestId);
      }
      return databaseUnavailableResponse(error, requestId);
    }
  }

  async function DELETE(
    request: Request,
    context: SearchRouteContext,
  ): Promise<Response> {
    const authenticated = await authenticateMutation(request, {
      trustedOrigin,
      authenticate,
    });
    if (!authenticated.ok) return authenticated.response;
    const { requestId, userId } = authenticated.caller;
    const { searchId } = await context.params;

    try {
      const deleted = await deleteOwnedSavedSearch(db, userId, searchId);
      if (!deleted) return errorResponse("SEARCH_NOT_FOUND", requestId);
      return dataResponse(OK, { id: searchId }, requestId);
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  return { GET, PATCH, DELETE };
}
