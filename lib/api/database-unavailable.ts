import { logApiFailure } from "./log-failure";
import { errorResponse } from "./respond";

export function databaseUnavailableResponse(
  error: unknown,
  requestId: string,
): Response {
  logApiFailure("DATABASE_UNAVAILABLE", requestId, error);
  return errorResponse("DATABASE_UNAVAILABLE", requestId);
}
