import { randomUUID } from "node:crypto";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { relations } from "../../db/schema";
import { recordActivityDay } from "../accounts/record-activity-day";
import { safeNextPath } from "../domain/safe-next-path";
import type { RunInBackground } from "./account-emails";
import type { createAuth } from "./create-auth";
import { errorName, logAuthEvent } from "./log";

const SIGN_IN_PATH = "/sign-in";

const UNAUTHENTICATED = {
  status: 401,
  code: "UNAUTHENTICATED",
  message: "Sign in to continue.",
};

type SessionDependencies = {
  auth: Pick<ReturnType<typeof createAuth>, "api">;
  db: NodePgDatabase<typeof relations>;
  getHeaders: () => Promise<Headers>;
  redirect: (url: string) => never;
  runInBackground: RunInBackground;
  now: () => Date;
};

function signInPath(nextPath: string): string {
  const next = safeNextPath(nextPath);
  if (!next) return SIGN_IN_PATH;
  return `${SIGN_IN_PATH}?${new URLSearchParams({ next })}`;
}

function unauthenticatedResponse(requestId: string): Response {
  const { status, code, message } = UNAUTHENTICATED;
  return Response.json(
    { error: { code, message }, meta: { requestId } },
    {
      status,
      headers: { "Cache-Control": "no-store", "x-request-id": requestId },
    },
  );
}

export function createSessionHelpers({
  auth,
  db,
  getHeaders,
  redirect,
  runInBackground,
  now,
}: SessionDependencies) {
  async function recordActivity(userId: string): Promise<void> {
    try {
      await recordActivityDay(db, userId, now());
    } catch (error) {
      logAuthEvent("error", "ACTIVITY_RECORD_FAILED", {
        error: errorName(error),
        requestId: randomUUID(),
      });
    }
  }

  async function getUser() {
    const session = await auth.api.getSession({
      headers: await getHeaders(),
      query: { disableRefresh: true },
    });
    if (!session) return null;

    runInBackground(recordActivity(session.user.id));
    return session.user;
  }

  async function requireUser(nextPath: string) {
    return (await getUser()) ?? redirect(signInPath(nextPath));
  }

  async function requireApiUser(requestId: string) {
    return (await getUser()) ?? unauthenticatedResponse(requestId);
  }

  return { getUser, requireUser, requireApiUser };
}
