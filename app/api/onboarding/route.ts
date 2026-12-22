import { createOnboardingHandler } from "@/lib/accounts/onboarding-route";
import { creationRouteDeps } from "@/lib/searches/creation-route-deps";

export const POST = createOnboardingHandler(creationRouteDeps);
