import { randomUUID } from "node:crypto";
import * as z from "zod";
import type { Database } from "@/db/types";
import { databaseUnavailableResponse } from "@/lib/api/database-unavailable";
import { toFieldDetails } from "@/lib/api/field-details";
import {
  authenticateRequest,
  readMutation,
  type Authenticate,
} from "@/lib/api/read-mutation";
import { dataResponse, errorResponse } from "@/lib/api/respond";
import {
  listNotifications,
  markNotificationRead,
  type NotificationEntry,
} from "./notification-history";

const OK = 200;

const listQuerySchema = z.strictObject({
  unreadOnly: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

const markReadSchema = z.strictObject({ read: z.literal(true) });

export type NotificationsRouteDeps = {
  db: Database;
  now: () => Date;
  authenticate: Authenticate;
  trustedOrigin: string;
};

type NotificationContext = { params: Promise<{ notificationId: string }> };

function toNotificationResponse(entry: NotificationEntry) {
  return {
    ...entry,
    readAt: entry.readAt?.toISOString() ?? null,
    createdAt: entry.createdAt.toISOString(),
  };
}

export function createNotificationsHandlers({
  db,
  now,
  authenticate,
  trustedOrigin,
}: NotificationsRouteDeps) {
  async function GET(request: Request): Promise<Response> {
    const requestId = randomUUID();
    const user = await authenticateRequest(authenticate, requestId);
    if (user instanceof Response) return user;

    const query = listQuerySchema.safeParse(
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
      const entries = await listNotifications(db, user.id, query.data);
      return dataResponse(
        OK,
        { notifications: entries.map(toNotificationResponse) },
        requestId,
      );
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  async function PATCH(
    request: Request,
    context: NotificationContext,
  ): Promise<Response> {
    const read = await readMutation(request, {
      schema: markReadSchema,
      trustedOrigin,
      authenticate,
    });
    if (!read.ok) return read.response;
    const { requestId, userId } = read.mutation;
    const { notificationId } = await context.params;

    try {
      const marked = await markNotificationRead(
        db,
        userId,
        notificationId,
        now(),
      );
      if (!marked) return errorResponse("NOTIFICATION_NOT_FOUND", requestId);
      return dataResponse(OK, { id: notificationId }, requestId);
    } catch (error) {
      return databaseUnavailableResponse(error, requestId);
    }
  }

  return { GET, PATCH };
}
