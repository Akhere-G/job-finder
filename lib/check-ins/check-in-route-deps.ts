import "server-only";
import { db } from "@/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { config } from "@/lib/config";
import { createCheckInHandlers } from "./check-in-routes";

export const checkInHandlers = createCheckInHandlers({
  db,
  now: () => new Date(),
  authenticate: requireApiUser,
  trustedOrigin: new URL(config.BETTER_AUTH_URL).origin,
  enabled: config.CHECK_INS_ENABLED,
});
