const EMAIL_ADDRESS = /\S+@\S+/g;
const MESSAGE_DETAIL = /[:\n]/;

type AuthLogLevel = "info" | "warn" | "error";

export function summariseLogMessage(message: unknown): string {
  if (typeof message !== "string") return errorName(message);

  const [summary] = message.split(MESSAGE_DETAIL, 1);
  return summary.replace(EMAIL_ADDRESS, "[redacted]");
}

export function errorName(error: unknown): string {
  return error instanceof Error ? error.constructor.name : "UnknownError";
}

export function logAuthEvent(
  level: AuthLogLevel,
  code: string,
  details: Record<string, string | number>,
): void {
  console[level](JSON.stringify({ code, ...details }));
}
