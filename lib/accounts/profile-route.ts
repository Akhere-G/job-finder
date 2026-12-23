import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { profiles } from "@/db/profile-schema";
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
import { profileInputSchema } from "./profile-input";
import { toProfileResponse } from "./profile-response";
import { ProfileVersionConflictError, saveProfile } from "./save-profile";

const SAVED = 200;
const CREATED = 201;

const saveProfileSchema = profileInputSchema.extend({
  expectedVersion: z.number().int().min(0),
});

export type ProfileRouteDeps = {
  db: Database;
  now: () => Date;
  dispatchSearchRun: DispatchSearchRun;
  authenticate: Authenticate;
  trustedOrigin: string;
};

type RouteHandler = (request: Request) => Promise<Response>;

export function createProfileHandlers({
  db,
  now,
  dispatchSearchRun,
  authenticate,
  trustedOrigin,
}: ProfileRouteDeps) {
  const GET: RouteHandler = async () => {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;

    try {
      const [profile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id));
      if (!profile) return errorResponse("PROFILE_NOT_FOUND", requestId);
      return dataResponse(
        SAVED,
        { profile: toProfileResponse(profile) },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  };

  const PUT: RouteHandler = async (request) => {
    const read = await readMutation(request, {
      schema: saveProfileSchema,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const {
      requestId,
      userId,
      body: { expectedVersion, ...input },
    } = read.mutation;

    try {
      const { profile, created, searchRuns } = await saveProfile(
        db,
        userId,
        input,
        expectedVersion,
        now(),
      );
      for (const searchRun of searchRuns) {
        await dispatchPendingRun(dispatchSearchRun, searchRun, requestId);
      }
      return dataResponse(
        created ? CREATED : SAVED,
        {
          profile: toProfileResponse(profile),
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
