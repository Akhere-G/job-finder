import { errorName } from "@/lib/auth/log";

const SQLSTATE = /^[0-9A-Z]{5}$/;

function ownSqlState(value: unknown): string | null {
  if (typeof value !== "object" || value === null || !("code" in value)) {
    return null;
  }
  const { code } = value;
  return typeof code === "string" && SQLSTATE.test(code) ? code : null;
}

function sqlStateOf(error: unknown): string | null {
  const own = ownSqlState(error);
  if (own) return own;
  return error instanceof Error ? ownSqlState(error.cause) : null;
}

export function logApiFailure(
  code: string,
  requestId: string,
  error: unknown,
): void {
  const sqlState = sqlStateOf(error);
  console.error(
    JSON.stringify({
      code,
      requestId,
      error: errorName(error),
      ...(sqlState ? { sqlState } : {}),
    }),
  );
}
