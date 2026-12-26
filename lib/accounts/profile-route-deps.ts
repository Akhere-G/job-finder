import "server-only";
import { db } from "@/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { config } from "@/lib/config";
import { runTodaysMatch } from "@/lib/matching/run-todays-match";
import type { ProfileRouteDeps } from "./profile-route";

export const profileRouteDeps: ProfileRouteDeps = {
  db,
  now: () => new Date(),
  runTodaysMatch: (userId) =>
    runTodaysMatch({ db, now: () => new Date() }, userId),
  authenticate: requireApiUser,
  trustedOrigin: new URL(config.BETTER_AUTH_URL).origin,
};
