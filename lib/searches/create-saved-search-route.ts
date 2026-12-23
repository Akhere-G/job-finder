import { readIdempotentMutation } from "@/lib/api/read-idempotent-mutation";
import { dataResponse } from "@/lib/api/respond";
import { logProductEvent } from "@/lib/metrics/product-events";
import {
  creationIdempotencyKey,
  createSavedSearchOnce,
} from "./create-saved-search";
import {
  creationFailureResponse,
  dispatchCreatedRun,
  type CreationRouteDeps,
} from "./creation-route";
import { createSavedSearchSchema } from "./saved-search-input";
import {
  toSavedSearchResponse,
  toSearchRunResponse,
} from "./saved-search-response";

export function createSavedSearchHandler(deps: CreationRouteDeps) {
  const { db, now, authenticate, trustedOrigin } = deps;

  return async function createSavedSearch(request: Request): Promise<Response> {
    const read = await readIdempotentMutation(request, {
      schema: createSavedSearchSchema,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const { requestId, userId, idempotencyKey, body } = read.mutation;

    try {
      const created = await db.transaction((tx) =>
        createSavedSearchOnce(
          tx,
          {
            userId,
            name: body.name,
            criteria: body.criteria,
            idempotencyKey: creationIdempotencyKey(
              "create-search",
              userId,
              idempotencyKey,
            ),
          },
          now(),
        ),
      );
      if (!created.replayed) logProductEvent("search_saved", userId);
      const { savedSearch, searchRun, dispatchStatus } =
        await dispatchCreatedRun(deps, created, requestId);
      return dataResponse(
        201,
        {
          savedSearch: toSavedSearchResponse(savedSearch),
          searchRun: toSearchRunResponse(searchRun),
          dispatchStatus,
        },
        requestId,
      );
    } catch (error) {
      return creationFailureResponse(error, requestId);
    }
  };
}
