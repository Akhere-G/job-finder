import "server-only";
import { db } from "@/db/client";
import type { Database } from "@/db/types";
import type { Authenticate } from "@/lib/api/read-mutation";
import { config } from "@/lib/config";
import { requireApiUser } from "./session";

export type AppRouteDeps = {
  db: Database;
  now: () => Date;
  authenticate: Authenticate;
  trustedOrigin: string;
};

export const appRouteDeps: AppRouteDeps = {
  db,
  now: () => new Date(),
  authenticate: requireApiUser,
  trustedOrigin: new URL(config.BETTER_AUTH_URL).origin,
};
