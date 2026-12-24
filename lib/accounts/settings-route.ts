import { randomUUID } from "node:crypto";
import * as z from "zod";
import type { Database } from "@/db/types";
import { databaseUnavailableResponse } from "@/lib/api/database-unavailable";
import {
  authenticateRequest,
  readMutation,
  type Authenticate,
} from "@/lib/api/read-mutation";
import { dataResponse, errorResponse } from "@/lib/api/respond";
import {
  EmailNotVerifiedError,
  readDigestSettings,
  setEmailDigests,
} from "./digest-settings";

const OK = 200;

const updateSettingsSchema = z.strictObject({
  emailDigestsEnabled: z.boolean(),
});

export type SettingsRouteDeps = {
  db: Database;
  now: () => Date;
  authenticate: Authenticate;
  trustedOrigin: string;
};

type RouteHandler = (request: Request) => Promise<Response>;

export function createSettingsHandlers({
  db,
  now,
  authenticate,
  trustedOrigin,
}: SettingsRouteDeps) {
  const GET: RouteHandler = async () => {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;

    try {
      const settings = await readDigestSettings(db, user.id);
      return dataResponse(OK, { settings }, requestId);
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  };

  const PATCH: RouteHandler = async (request) => {
    const read = await readMutation(request, {
      schema: updateSettingsSchema,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const { requestId, userId, body } = read.mutation;

    try {
      const settings = await setEmailDigests(
        db,
        userId,
        body.emailDigestsEnabled,
        now(),
      );
      return dataResponse(OK, { settings }, requestId);
    } catch (error) {
      if (error instanceof EmailNotVerifiedError) {
        return errorResponse("EMAIL_NOT_VERIFIED", requestId);
      }
      return databaseUnavailableResponse(error, requestId);
    }
  };

  return { GET, PATCH };
}
