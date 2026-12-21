import { GOOGLE_LINK_REFUSAL } from "@/lib/auth/messages";

const REQUEST_TIMEOUT_MS = 15_000;
const SECONDS_PER_MINUTE = 60;
const TOO_MANY_REQUESTS = 429;

const UNREACHABLE_MESSAGE =
  "Couldn’t reach BuzzScout. Check your connection and try again. What you typed is still here.";

type FetchOptions = {
  timeout: number;
  onError: (context: { response: Response }) => void;
};

type AuthResult = {
  error: { status: number; code?: string } | null;
};

export type AuthFailure = {
  status: number | null;
  code?: string;
  retryAfter: string | null;
};

export async function requestAuth(
  send: (fetchOptions: FetchOptions) => Promise<AuthResult>,
): Promise<AuthFailure | null> {
  let retryAfter: string | null = null;
  try {
    const { error } = await send({
      timeout: REQUEST_TIMEOUT_MS,
      onError: ({ response }) => {
        retryAfter = response.headers.get("Retry-After");
      },
    });
    return error && { status: error.status, code: error.code, retryAfter };
  } catch {
    return { status: null, retryAfter };
  }
}

export function requestFailureMessage({
  status,
  retryAfter,
}: AuthFailure): string {
  const waitSeconds = Number(retryAfter);
  if (status !== TOO_MANY_REQUESTS || !(waitSeconds > 0)) {
    return UNREACHABLE_MESSAGE;
  }

  const minutes = Math.ceil(waitSeconds / SECONDS_PER_MINUTE);
  const unit = minutes === 1 ? "minute" : "minutes";
  return `Too many attempts. Try again in ${minutes} ${unit}.`;
}

export function googleErrorMessage(errorCode: string | null): string | null {
  if (errorCode === null) return null;
  if (errorCode === "access_denied") {
    return "Google sign-in was cancelled. Try again, or use your email and password.";
  }
  if (errorCode === GOOGLE_LINK_REFUSAL.code) {
    return GOOGLE_LINK_REFUSAL.message;
  }
  return "Couldn’t sign you in with Google. Try again, or use your email and password.";
}
