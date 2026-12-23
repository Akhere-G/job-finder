import "server-only";
import { db } from "@/db/client";
import { requireApiUser } from "@/lib/auth/session";
import { config } from "@/lib/config";
import type { CreationRouteDeps } from "./creation-route";
import { dispatchSearchRun } from "./search-run-dispatcher";

export const creationRouteDeps: CreationRouteDeps = {
  db,
  now: () => new Date(),
  dispatchSearchRun,
  authenticate: requireApiUser,
  trustedOrigin: new URL(config.BETTER_AUTH_URL).origin,
};
