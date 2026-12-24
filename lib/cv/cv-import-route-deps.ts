import "server-only";
import { googleWebIdentityCredentials } from "@/lib/aws/google-web-identity";
import { getUser } from "@/lib/auth/session";
import { config } from "@/lib/config";
import { knownNamesFor } from "@/lib/embeddings/redact-contact-details";
import { checkCvImportLimit } from "@/lib/rate-limit";
import { createBedrockCvClient } from "./bedrock-cv-client";
import type { CvImportRouteDeps } from "./cv-import-route";
import { CV_MODEL_REGION } from "./cv-model";
import { extractCvSuggestion } from "./extract-cv-suggestion";

const cvModelClient = createBedrockCvClient(
  config.CV_BEDROCK_ROLE_ARN
    ? {
        credentials: googleWebIdentityCredentials(
          config.CV_BEDROCK_ROLE_ARN,
          CV_MODEL_REGION,
        ),
      }
    : {},
);

export const cvImportRouteDeps: CvImportRouteDeps = {
  enabled: config.CV_IMPORT_ENABLED,
  trustedOrigin: new URL(config.BETTER_AUTH_URL).origin,
  getUser: async () => {
    const user = await getUser();
    return user ? { id: user.id, knownNames: knownNamesFor(user) } : null;
  },
  checkLimit: checkCvImportLimit,
  extractSuggestion: async (text, knownNames) =>
    (await extractCvSuggestion(text, knownNames, cvModelClient)).suggestion,
};
