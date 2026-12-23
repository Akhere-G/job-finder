import { SFNClient } from "@aws-sdk/client-sfn";
import type { Logger } from "@/lib/logging/logger";
import {
  startDailyWorkflow,
  type DailyExecution,
} from "@/lib/workflow/start-daily-workflow";
import { createStartExecution } from "@/lib/workflow/start-execution";
import { logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";

const STATE_MACHINE_ARN_VARIABLE = "STATE_MACHINE_ARN";
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 3;

type StartDailyWorkflowDeps = {
  env: Record<string, string | undefined>;
  createStartExecution: (
    stateMachineArn: string,
  ) => (execution: DailyExecution) => Promise<void>;
  startDailyWorkflow: typeof startDailyWorkflow;
  logger: Logger;
};

function readStateMachineArn(env: StartDailyWorkflowDeps["env"]): string {
  const stateMachineArn = env[STATE_MACHINE_ARN_VARIABLE];
  if (!stateMachineArn) {
    throw new Error(`${STATE_MACHINE_ARN_VARIABLE} is not set.`);
  }
  return stateMachineArn;
}

export function createStartDailyWorkflowHandler(deps: StartDailyWorkflowDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "start_daily_workflow_failed",
      async (contextLogger) => {
        const stateMachineArn = readStateMachineArn(deps.env);
        const result = await deps.startDailyWorkflow(
          { startExecution: deps.createStartExecution(stateMachineArn) },
          event,
        );
        contextLogger.info("daily_workflow_start_finished", {
          runDate: result.runDate,
          outcome: result.outcome,
        });
        return result;
      },
    );
  };
}

export function createStepFunctionsClient(): SFNClient {
  return new SFNClient({
    requestHandler: { requestTimeout: REQUEST_TIMEOUT_MS },
    maxAttempts: MAX_ATTEMPTS,
  });
}

export const handler = createStartDailyWorkflowHandler({
  env: process.env,
  createStartExecution: (stateMachineArn) =>
    createStartExecution({
      client: createStepFunctionsClient(),
      stateMachineArn,
    }),
  startDailyWorkflow,
  logger,
});
