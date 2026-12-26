const SIGNED_IN_HOME_PATH = "/jobs";

export function authRedirectPath(next: string | null): string {
  return next ?? SIGNED_IN_HOME_PATH;
}
