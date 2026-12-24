import { randomUUID } from "node:crypto";
import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";
import type { Database } from "@/db/types";
import { databaseUnavailableResponse } from "@/lib/api/database-unavailable";
import { toFieldDetails } from "@/lib/api/field-details";
import {
  authenticateMutation,
  authenticateRequest,
  readMutation,
  type Authenticate,
} from "@/lib/api/read-mutation";
import { dataResponse, errorResponse } from "@/lib/api/respond";
import { logProductEvent } from "@/lib/metrics/product-events";
import {
  deleteOwnedApplication,
  findJobClosedAt,
  listOwnedApplications,
  saveApplication,
} from "./application-queries";
import {
  applicationChangeSchema,
  listApplicationsQuerySchema,
} from "./application-input";
import {
  toApplicationResponse,
  toListedApplicationResponse,
} from "./application-response";

const OK = 200;
const CREATED = 201;
const FOREIGN_KEY_VIOLATION = "23503";
const APPLICATION_JOB_FOREIGN_KEY = "applications_job_id_jobs_id_fkey";

export type ApplicationRouteDeps = {
  db: Database;
  now: () => Date;
  authenticate: Authenticate;
  trustedOrigin: string;
};

type ApplicationRouteContext = { params: Promise<{ jobId: string }> };

class JobNotFoundError extends Error {}

function isJobGone(error: unknown): boolean {
  if (error instanceof JobNotFoundError) return true;
  return (
    error instanceof DrizzleQueryError &&
    error.cause instanceof DatabaseError &&
    error.cause.code === FOREIGN_KEY_VIOLATION &&
    error.cause.constraint === APPLICATION_JOB_FOREIGN_KEY
  );
}

export function createApplicationsListHandler({
  db,
  authenticate,
}: ApplicationRouteDeps) {
  return async function GET(request: Request): Promise<Response> {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;

    const query = listApplicationsQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!query.success) {
      return errorResponse(
        "INVALID_FIELD",
        requestId,
        toFieldDetails(query.error),
      );
    }

    try {
      const page = await listOwnedApplications(db, user.id, query.data);
      return dataResponse(
        OK,
        {
          applications: page.applications.map(toListedApplicationResponse),
          nextCursor: page.nextCursor,
        },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  };
}

export function createApplicationHandlers(deps: ApplicationRouteDeps) {
  const { db, now, authenticate, trustedOrigin } = deps;

  async function PUT(
    request: Request,
    context: ApplicationRouteContext,
  ): Promise<Response> {
    const read = await readMutation(request, {
      schema: applicationChangeSchema,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const { requestId, userId, body } = read.mutation;
    const { jobId } = await context.params;

    try {
      const saved = await db.transaction(async (tx) => {
        const job = await findJobClosedAt(tx, jobId);
        if (!job) throw new JobNotFoundError("Job not found");
        const application = await saveApplication(
          tx,
          userId,
          jobId,
          body,
          now(),
        );
        return { application, closedAt: job.closedAt };
      });
      if (saved.application.statusChanged) {
        logProductEvent("application_status_changed", userId);
      }
      return dataResponse(
        saved.application.created ? CREATED : OK,
        {
          application: toApplicationResponse(saved.application, saved.closedAt),
        },
        requestId,
      );
    } catch (error) {
      if (isJobGone(error)) {
        return errorResponse("JOB_NOT_FOUND", requestId);
      }
      return databaseUnavailableResponse(error, requestId);
    }
  }

  async function DELETE(
    request: Request,
    context: ApplicationRouteContext,
  ): Promise<Response> {
    const authenticated = await authenticateMutation(request, {
      trustedOrigin,
      authenticate,
    });
    if (!authenticated.ok) return authenticated.response;
    const { requestId, userId } = authenticated.caller;
    const { jobId } = await context.params;

    try {
      const deleted = await deleteOwnedApplication(db, userId, jobId);
      if (!deleted) return errorResponse("APPLICATION_NOT_FOUND", requestId);
      return dataResponse(OK, { jobId }, requestId);
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  return { PUT, DELETE };
}
