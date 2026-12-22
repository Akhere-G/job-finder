export const ONBOARDING_COMPLETE_PATH = "/onboarding/complete";
const SIGNED_IN_HOME_PATH = "/searches";

export function authRedirectPath(
  next: string | null,
  hasOnboardingDraft: boolean,
): string {
  if (next) return next;
  return hasOnboardingDraft ? ONBOARDING_COMPLETE_PATH : SIGNED_IN_HOME_PATH;
}
