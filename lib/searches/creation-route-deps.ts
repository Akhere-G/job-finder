import "server-only";
import { db } from "@/db/client";
import { boardAdapters } from "@/lib/ats/board-adapters";
import { requireApiUser } from "@/lib/auth/session";
import { config } from "@/lib/config";
import type { CreationRouteDeps } from "./creation-route";

export const creationRouteDeps: CreationRouteDeps = {
  db,
  adapters: boardAdapters,
  now: () => new Date(),
  authenticate: requireApiUser,
  trustedOrigin: new URL(config.BETTER_AUTH_URL).origin,
};
