import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import type { Database } from "@/db/types";
import { readUnsubscribeToken } from "./unsubscribe-token";

const SEE_OTHER = 303;
const CONFIRMATION_PATH = "/unsubscribed";
const INVALID_LINK_QUERY = "?error=invalid";

export type UnsubscribeRouteDeps = {
  db: Database;
  now: () => Date;
  secret: string;
  appUrl: string;
};

function redirectTo(url: string): Response {
  return new Response(null, {
    status: SEE_OTHER,
    headers: { location: url, "cache-control": "no-store" },
  });
}

export function createUnsubscribeHandler({
  db,
  now,
  secret,
  appUrl,
}: UnsubscribeRouteDeps) {
  const confirmationUrl = `${appUrl}${CONFIRMATION_PATH}`;

  return async function GET(request: Request): Promise<Response> {
    const token = new URL(request.url).searchParams.get("token") ?? "";
    const userId = readUnsubscribeToken(secret, token);
    if (!userId) {
      return redirectTo(`${confirmationUrl}${INVALID_LINK_QUERY}`);
    }

    await db
      .update(users)
      .set({ emailDigestsEnabled: false, updatedAt: now() })
      .where(eq(users.id, userId));
    return redirectTo(confirmationUrl);
  };
}
