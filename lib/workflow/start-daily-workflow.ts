import { z } from "zod";
import { dailyExecutionName, londonDate } from "@/lib/domain/london-date";

export class ExecutionAlreadyExistsError extends Error {}

export type DailyExecution = {
  name: string;
  input: { runDate: string };
};

export type StartDailyWorkflowDeps = {
  startExecution: (execution: DailyExecution) => Promise<void>;
};

export type StartDailyWorkflowResult = {
  executionName: string;
  runDate: string;
  outcome: "started" | "already_started";
};

const eventSchema = z.object({
  scheduledTime: z.iso.datetime({ offset: true }),
});

export async function startDailyWorkflow(
  { startExecution }: StartDailyWorkflowDeps,
  event: unknown,
): Promise<StartDailyWorkflowResult> {
  const { scheduledTime } = eventSchema.parse(event);
  const runDate = londonDate(new Date(scheduledTime));
  const executionName = dailyExecutionName(runDate);

  try {
    await startExecution({ name: executionName, input: { runDate } });
  } catch (error) {
    if (error instanceof ExecutionAlreadyExistsError) {
      return { executionName, runDate, outcome: "already_started" };
    }
    throw error;
  }
  return { executionName, runDate, outcome: "started" };
}
