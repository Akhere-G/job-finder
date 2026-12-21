import { safeNextPath } from "@/lib/domain/safe-next-path";

const SIGN_IN_PATH = "/sign-in";

function signInHref(returnTo: string): string {
  const next = safeNextPath(returnTo);
  if (!next) return SIGN_IN_PATH;
  return `${SIGN_IN_PATH}?${new URLSearchParams({ next })}`;
}

export default function SessionExpiredNotice({
  returnTo,
}: {
  returnTo: string;
}) {
  return (
    <div
      role="alert"
      className="grid gap-1 rounded-md border border-s-4 border-divider border-s-destructive p-3 text-sm leading-6"
    >
      <p>
        Your session has ended. Sign in again, then come back here to carry on.
        What you’ve entered is still on this page.
      </p>
      <a
        href={signInHref(returnTo)}
        target="_blank"
        rel="noopener"
        className="inline-flex min-h-11 items-center text-foreground underline underline-offset-4"
      >
        Sign in again (opens in a new tab)
      </a>
    </div>
  );
}
