export type LogLevel = "info" | "error";
export type LogRecord = Record<string, string | number | boolean>;
export type LogSink = (level: LogLevel, record: LogRecord) => void;
export type LogDetails = Record<string, unknown>;

export type Logger = {
  info(event: string, details?: LogDetails): void;
  error(event: string, details?: LogDetails): void;
};

export type LogContext = {
  runDate?: string;
  executionId?: string;
};

const ALLOWED_FIELDS = new Set([
  "runDate",
  "executionId",
  "boardId",
  "searchRunId",
  "matchRunId",
  "messageId",
  "errorClass",
  "status",
  "outcome",
  "boardsClaimed",
  "refreshed",
  "failed",
  "lease_lost",
  "embedded",
  "skipped",
  "totalBoards",
  "failedBoards",
  "historyEventsEstimate",
  "republished",
  "jobsCleared",
  "searchRunsDeleted",
  "notificationsDeleted",
  "jobInsightsDeleted",
  "dailyMatchesDeleted",
  "matchRunsDeleted",
  "reason",
  "errorCode",
  "extracted",
  "invalidOutputs",
]);

const MAX_VALUE_LENGTH = 200;
const REDACTED = "[redacted]";
const LINK = /https?:\/\/\S+/g;
const BEARER_TOKEN = /Bearer\s+\S+/g;
const EMAIL_ADDRESS = /[^\s@]+@[^\s@]+/g;
const RUN_DATE = /^\d{4}-\d{2}-\d{2}$/;
const EXECUTION_ID = /^[A-Za-z0-9:_\-./]{1,200}$/;

function redact(value: string): string {
  return value
    .replace(LINK, REDACTED)
    .replace(BEARER_TOKEN, REDACTED)
    .replace(EMAIL_ADDRESS, REDACTED)
    .slice(0, MAX_VALUE_LENGTH);
}

function sanitiseValue(value: unknown): string | number | boolean | undefined {
  if (typeof value === "string") return redact(value);
  if (typeof value === "number")
    return Number.isFinite(value) ? value : undefined;
  if (typeof value === "boolean") return value;
  return undefined;
}

function sanitise(details: LogDetails): LogRecord {
  const record: LogRecord = {};
  for (const [key, value] of Object.entries(details)) {
    if (!ALLOWED_FIELDS.has(key)) continue;
    const clean = sanitiseValue(value);
    if (clean !== undefined) record[key] = clean;
  }
  return record;
}

function isCalendarDate(value: string): boolean {
  if (!RUN_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)
  );
}

export function parseLogContext(event: unknown): LogContext {
  const context: LogContext = {};
  if (typeof event !== "object" || event === null || Array.isArray(event)) {
    return context;
  }
  const runDate: unknown = Reflect.get(event, "runDate");
  const executionId: unknown = Reflect.get(event, "executionId");
  if (typeof runDate === "string" && isCalendarDate(runDate)) {
    context.runDate = runDate;
  }
  if (typeof executionId === "string" && EXECUTION_ID.test(executionId)) {
    context.executionId = executionId;
  }
  return context;
}

export function withLogContext(logger: Logger, context: LogContext): Logger {
  return {
    info: (event, details) => logger.info(event, { ...details, ...context }),
    error: (event, details) => logger.error(event, { ...details, ...context }),
  };
}

export function createLogger(sink: LogSink, context: LogContext = {}): Logger {
  function write(level: LogLevel, event: string, details: LogDetails = {}) {
    sink(level, {
      level,
      event,
      ...sanitise(details),
      ...sanitise(context),
    });
  }
  return {
    info: (event, details) => write("info", event, details),
    error: (event, details) => write("error", event, details),
  };
}
