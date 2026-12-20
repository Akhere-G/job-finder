import { randomUUID } from "node:crypto";
import { authErrorResponse } from "./error-response";
import { errorName, logAuthEvent } from "./log";

const SERVER_ERROR = {
  status: 500,
  code: "INTERNAL_SERVER_ERROR",
  message: "Something went wrong. Try again later.",
};

type AuthHandler = (request: Request) => Promise<Response>;

export function handleFailures(handle: AuthHandler): AuthHandler {
  return async (request) => {
    const requestId = randomUUID();
    try {
      const response = await handle(request);
      if (response.status >= SERVER_ERROR.status) {
        logAuthEvent("error", "AUTH_REQUEST_FAILED", {
          status: response.status,
          requestId,
        });
      }
      return response;
    } catch (error) {
      logAuthEvent("error", "AUTH_REQUEST_FAILED", {
        error: errorName(error),
        status: SERVER_ERROR.status,
        requestId,
      });
      return authErrorResponse(SERVER_ERROR, requestId);
    }
  };
}
