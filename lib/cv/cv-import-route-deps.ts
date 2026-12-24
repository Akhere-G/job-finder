import "server-only";
import { getUser } from "@/lib/auth/session";
import { config } from "@/lib/config";
import { checkCvImportLimit } from "@/lib/rate-limit";
import type { CvImportRouteDeps } from "./cv-import-route";

export const cvImportRouteDeps: CvImportRouteDeps = {
  enabled: config.CV_IMPORT_ENABLED,
  trustedOrigin: new URL(config.BETTER_AUTH_URL).origin,
  getUserId: async () => (await getUser())?.id ?? null,
  checkLimit: checkCvImportLimit,
};
