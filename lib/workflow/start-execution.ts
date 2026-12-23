import { StartExecutionCommand } from "@aws-sdk/client-sfn";
import {
  ExecutionAlreadyExistsError,
  type DailyExecution,
} from "./start-daily-workflow";

const EXECUTION_ALREADY_EXISTS_ERROR_NAME = "ExecutionAlreadyExists";

export type StepFunctionsClient = {
  send(command: StartExecutionCommand): Promise<unknown>;
};

type CreateStartExecutionOptions = {
  client: StepFunctionsClient;
  stateMachineArn: string;
};

function isExecutionAlreadyExists(error: unknown): boolean {
  return (
    error instanceof Error && error.name === EXECUTION_ALREADY_EXISTS_ERROR_NAME
  );
}

export function createStartExecution({
  client,
  stateMachineArn,
}: CreateStartExecutionOptions) {
  return async function startExecution({
    name,
    input,
  }: DailyExecution): Promise<void> {
    try {
      await client.send(
        new StartExecutionCommand({
          stateMachineArn,
          name,
          input: JSON.stringify(input),
        }),
      );
    } catch (error) {
      if (isExecutionAlreadyExists(error)) {
        throw new ExecutionAlreadyExistsError();
      }
      throw error;
    }
  };
}
