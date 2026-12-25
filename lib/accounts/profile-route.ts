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
  dispatchPendingRun,
  type DispatchSearchRun,
} from "@/lib/searches/creation-route";
import { toProfileDetailsResponse } from "./profile-details";
import { profileDetailsSchema } from "./profile-details-input";
import { readProfileDetails } from "./read-profile-details";
import { ProfileVersionConflictError, saveProfile } from "./save-profile";

const SAVED = 200;
const CREATED = 201;

const PROFILE_MAX_BODY_BYTES = 128 * 1024;

const saveProfileSchema = profileDetailsSchema.extend({
  expectedVersion: z.number().int().min(0),
});

export type ProfileRouteDeps = {
  db: Database;
  now: () => Date;
  dispatchSearchRun: DispatchSearchRun;
  runTodaysMatch: (userId: string) => Promise<unknown>;
  authenticate: Authenticate;
  trustedOrigin: string;
};

type RouteHandler = (request: Request) => Promise<Response>;

export function createProfileHandlers({
  db,
  now,
  dispatchSearchRun,
  runTodaysMatch,
  authenticate,
  trustedOrigin,
}: ProfileRouteDeps) {
  const GET: RouteHandler = async () => {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;

    try {
      const stored = await readProfileDetails(db, user.id);
      if (!stored) return errorResponse("PROFILE_NOT_FOUND", requestId);
      return dataResponse(
        SAVED,
        { profile: toProfileDetailsResponse(stored, now()) },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  };

  const PUT: RouteHandler = async (request) => {
    const read = await readMutation(request, {
      schema: saveProfileSchema,
      maxBodyBytes: PROFILE_MAX_BODY_BYTES,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const {
      requestId,
      userId,
      body: { expectedVersion, ...details },
    } = read.mutation;

    try {
      const savedAt = now();
      const { profile, created, searchRuns } = await saveProfile(
        db,
        userId,
        details,
        expectedVersion,
        savedAt,
      );
      for (const searchRun of searchRuns) {
        await dispatchPendingRun(dispatchSearchRun, searchRun, requestId);
      }
      await runTodaysMatch(userId);
      return dataResponse(
        created ? CREATED : SAVED,
        {
          profile: toProfileDetailsResponse(profile, savedAt),
          searchRunIds: searchRuns.map((searchRun) => searchRun.id),
        },
        requestId,
      );
    } catch (error) {
      if (error instanceof ProfileVersionConflictError) {
        return errorResponse("PROFILE_VERSION_CONFLICT", requestId);
      }
      return databaseUnavailableResponse(error, requestId);
    }
  };

  return { GET, PUT };
}
