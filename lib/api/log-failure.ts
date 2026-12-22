import { errorName } from "@/lib/auth/log";

export function logApiFailure(
  code: string,
  requestId: string,
  error: unknown,
): void {
  console.error(JSON.stringify({ code, requestId, error: errorName(error) }));
}
