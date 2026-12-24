import { db } from "@/db/client";
import { config } from "@/lib/config";
import { createUnsubscribeHandler } from "@/lib/notifications/unsubscribe-route";

export const GET = createUnsubscribeHandler({
  db,
  now: () => new Date(),
  secret: config.UNSUBSCRIBE_SECRET,
  appUrl: new URL(config.BETTER_AUTH_URL).origin,
});
