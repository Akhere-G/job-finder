import { errorName } from "@/lib/auth/log";
import {
  parseLogContext,
  withLogContext,
  type Logger,
} from "@/lib/logging/logger";

export async function runLoggedTask<Result>(
  logger: Logger,
  event: unknown,
  failureEvent: string,
  task: (contextLogger: Logger) => Promise<Result>,
): Promise<Result> {
  const contextLogger = withLogContext(logger, parseLogContext(event));
  try {
    return await task(contextLogger);
  } catch (error) {
    contextLogger.error(failureEvent, { errorClass: errorName(error) });
    throw error;
  }
}
