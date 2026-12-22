import { databaseUnavailableResponse } from "@/lib/api/database-unavailable";
import { readMutation } from "@/lib/api/read-mutation";
import { dataResponse } from "@/lib/api/respond";
import { importSavedJobsSchema } from "./application-input";
import type { ApplicationRouteDeps } from "./applications-routes";
import { importSavedJobs } from "./import-saved-jobs";

export function createImportSavedJobsHandler(deps: ApplicationRouteDeps) {
  const { db, now, authenticate, trustedOrigin } = deps;

  return async function importSavedJobsRoute(
    request: Request,
  ): Promise<Response> {
    const read = await readMutation(request, {
      schema: importSavedJobsSchema,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const { requestId, userId, body } = read.mutation;

    try {
      const result = await db.transaction((tx) =>
        importSavedJobs(tx, userId, body.jobIds, now()),
      );
      return dataResponse(200, result, requestId);
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  };
}
