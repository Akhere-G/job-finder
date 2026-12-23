import { eq } from "drizzle-orm";
import * as z from "zod";
import { profiles } from "@/db/profile-schema";
import { readIdempotentMutation } from "@/lib/api/read-idempotent-mutation";
import { dataResponse, errorResponse } from "@/lib/api/respond";
import { logProductEvent } from "@/lib/metrics/product-events";
import {
  createSavedSearchWithFirstRun,
  creationIdempotencyKey,
  findPriorCreation,
} from "@/lib/searches/create-saved-search";
import {
  creationFailureResponse,
  dispatchCreatedRun,
  type CreationRouteDeps,
} from "@/lib/searches/creation-route";
import { criteriaRequestSchema } from "@/lib/searches/saved-search-input";
import {
  toSavedSearchResponse,
  toSearchRunResponse,
} from "@/lib/searches/saved-search-response";
import { completeProfile, OnboardingCompleteError } from "./complete-profile";
import {
  assertSameOnboardingProfile,
  recordOnboardingProfileVersion,
} from "./onboarding-replay";
import { profileInputSchema } from "./profile-input";
import { toProfileResponse } from "./profile-response";

const onboardingSchema = z.strictObject({
  criteria: criteriaRequestSchema,
  profile: profileInputSchema,
});

export function createOnboardingHandler(deps: CreationRouteDeps) {
  const { db, now, authenticate, trustedOrigin } = deps;

  return async function onboard(request: Request): Promise<Response> {
    const read = await readIdempotentMutation(request, {
      schema: onboardingSchema,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const { requestId, userId, idempotencyKey, body } = read.mutation;
    const search = {
      userId,
      criteria: body.criteria,
      idempotencyKey: creationIdempotencyKey(
        "onboarding",
        userId,
        idempotencyKey,
      ),
    };

    try {
      let replayed = false;
      const created = await db.transaction(async (tx) => {
        const prior = await findPriorCreation(tx, search);
        if (prior) {
          await assertSameOnboardingProfile(
            tx,
            userId,
            prior.searchRun,
            body.profile,
          );
          replayed = true;
          return prior;
        }

        const profileVersion = await completeProfile(
          tx,
          userId,
          body.profile,
          now(),
        );
        const first = await createSavedSearchWithFirstRun(tx, search, now());
        await recordOnboardingProfileVersion(
          tx,
          first.searchRun.id,
          profileVersion,
        );
        return first;
      });
      if (!replayed) logProductEvent("onboarding_completed", userId);
      const { savedSearch, searchRun, dispatchStatus } =
        await dispatchCreatedRun(deps, created, requestId);
      const [profile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, userId));
      return dataResponse(
        201,
        {
          profile: toProfileResponse(profile),
          savedSearch: toSavedSearchResponse(savedSearch),
          searchRun: toSearchRunResponse(searchRun),
          dispatchStatus,
        },
        requestId,
      );
    } catch (error) {
      if (error instanceof OnboardingCompleteError) {
        return errorResponse("ONBOARDING_COMPLETE", requestId);
      }
      return creationFailureResponse(error, requestId);
    }
  };
}
