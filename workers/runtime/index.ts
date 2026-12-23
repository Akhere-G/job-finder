import { createSsmSecretReader } from "@/lib/config/ssm-secret-reader";
import { createLogger, type LogSink } from "@/lib/logging/logger";
import { createWorkerRuntimeLoader } from "./worker-runtime";

export const loadRuntime = createWorkerRuntimeLoader({
  env: process.env,
  secretReader: createSsmSecretReader(),
});

const writeToConsole: LogSink = (level, record) => {
  if (level === "error") console.error(record);
  else console.info(record);
};

export const logger = createLogger(writeToConsole);
