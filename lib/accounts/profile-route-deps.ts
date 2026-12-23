import "server-only";
import { db } from "@/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { config } from "@/lib/config";
import { dispatchSearchRun } from "@/lib/searches/search-run-dispatcher";
import type { ProfileRouteDeps } from "./profile-route";

export const profileRouteDeps: ProfileRouteDeps = {
  db,
  now: () => new Date(),
  dispatchSearchRun,
  authenticate: requireApiUser,
  trustedOrigin: new URL(config.BETTER_AUTH_URL).origin,
};
