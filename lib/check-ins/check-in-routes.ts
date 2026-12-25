import { randomUUID } from "node:crypto";
import * as z from "zod";
import type { Database } from "@/db/types";
import { databaseUnavailableResponse } from "@/lib/api/database-unavailable";
import {
  authenticateMutation,
  authenticateRequest,
  readMutation,
  type Authenticate,
} from "@/lib/api/read-mutation";
import { dataResponse, errorResponse } from "@/lib/api/respond";
import { CHECK_IN_ANSWERS, isCheckInDue } from "@/lib/domain/check-ins";
import { logProductEvent } from "@/lib/metrics/product-events";
import {
  answerCheckIn,
  findCheckInUser,
  snoozeCheckIns,
} from "./answer-check-in";
import {
  findCheckInCandidates,
  type CheckInCandidate,
} from "./find-check-in-candidates";

const OK = 200;

export type CheckInRouteDeps = {
  db: Database;
  now: () => Date;
  authenticate: Authenticate;
  trustedOrigin: string;
  enabled: boolean;
};

const checkInAnswerSchema = z.strictObject({
  jobId: z.uuid(),
  answer: z.enum(CHECK_IN_ANSWERS),
});

function toCheckInResponse(candidate: CheckInCandidate) {
  return {
    jobId: candidate.jobId,
    title: candidate.title,
    company: candidate.company,
    status: candidate.status,
    statusChangedAt: candidate.statusChangedAt.toISOString(),
  };
}

async function listDueCheckIns(
  db: Database,
  userId: string,
  now: Date,
): Promise<CheckInCandidate[]> {
  const user = await findCheckInUser(db, userId);
  if (!user || !isCheckInDue(user, now)) return [];
  return findCheckInCandidates(db, userId, now);
}

export function createCheckInHandlers({
  db,
  now,
  authenticate,
  trustedOrigin,
  enabled,
}: CheckInRouteDeps) {
  async function GET(): Promise<Response> {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;
    if (!enabled) return dataResponse(OK, { checkIns: [] }, requestId);

    try {
      const checkIns = await listDueCheckIns(db, user.id, now());
      return dataResponse(
        OK,
        { checkIns: checkIns.map(toCheckInResponse) },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  async function answer(request: Request): Promise<Response> {
    if (!enabled) return errorResponse("NOT_FOUND", randomUUID());
    const read = await readMutation(request, {
      schema: checkInAnswerSchema,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const { requestId, userId, body } = read.mutation;

    try {
      const result = await answerCheckIn(db, userId, body, now());
      if (result.outcome === "not_found") {
        return errorResponse("APPLICATION_NOT_FOUND", requestId);
      }
      if (result.outcome === "answer_not_allowed") {
        return errorResponse("INVALID_FIELD", requestId, [
          {
            field: "answer",
            message: "That answer does not fit this job's status.",
          },
        ]);
      }
      if (result.statusChanged) {
        logProductEvent("application_status_changed", userId);
      }
      const { application } = result;
      return dataResponse(
        OK,
        {
          application: {
            jobId: application.jobId,
            status: application.status,
            statusChangedAt: application.statusChangedAt.toISOString(),
          },
        },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  async function snooze(request: Request): Promise<Response> {
    if (!enabled) return errorResponse("NOT_FOUND", randomUUID());
    const authenticated = await authenticateMutation(request, {
      trustedOrigin,
      authenticate,
    });
    if (!authenticated.ok) return authenticated.response;
    const { requestId, userId } = authenticated.caller;

    try {
      const checkInDueAt = await snoozeCheckIns(db, userId, now());
      return dataResponse(
        OK,
        { checkInDueAt: checkInDueAt.toISOString() },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  return { GET, answer, snooze };
}
