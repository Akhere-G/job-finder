// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { evaluateIngestion } from "@/lib/workflow/evaluate-ingestion";
import {
  ExecutionAlreadyExistsError,
  startDailyWorkflow,
} from "@/lib/workflow/start-daily-workflow";
import { createEvaluateIngestionHandler } from "@/workers/evaluate-ingestion";
import { createReconcileNotificationsHandler } from "@/workers/reconcile-notifications";
import { createStartDailyWorkflowHandler } from "@/workers/start-daily-workflow";
import { createFakeLogger } from "./fake-worker-runtime";

const RUN_DATE = "2026-12-23";
const BOARD_ID = "5a1f0c6e-3f0a-4d3e-9a55-8d3b0d1c7a01";
const STATE_MACHINE_ARN =
  "arn:aws:states:eu-west-2:123456789012:stateMachine:buzzscout-production-daily-workflow";
const SCHEDULED_EVENT = { scheduledTime: "2026-12-23T05:00:00Z" };
const FAILURE_MESSAGE = "Rate exceeded marker-6d1b-distinctive";

function boardResult(outcome: "refreshed" | "failed") {
  return { boardId: BOARD_ID, outcome, jobsUpserted: 0, jobsClosed: 0 };
}

describe("evaluate-ingestion worker", () => {
  it("evaluates the Step Functions payload without a runtime", async () => {
    const evaluation = {
      majorOutage: false,
      totalBoards: 1,
      failedBoards: 0,
      failedProviders: [],
    };
    const task = vi.fn<typeof evaluateIngestion>(() => evaluation);
    const { logger } = createFakeLogger();
    const handler = createEvaluateIngestionHandler({
      evaluateIngestion: task,
      logger,
    });
    const event = { results: [[boardResult("refreshed")], [], []] };

    const result = await handler(event);

    expect(result).toBe(evaluation);
    expect(task).toHaveBeenCalledWith(event);
  });

  it("reports a major outage from the real evaluation", async () => {
    const { logger } = createFakeLogger();
    const handler = createEvaluateIngestionHandler({
      evaluateIngestion,
      logger,
    });

    await expect(
      handler({ results: [[boardResult("failed")], [], []] }),
    ).resolves.toMatchObject({
      majorOutage: true,
      failedProviders: ["greenhouse"],
    });
  });

  it("rejects an invalid payload and logs the error class but not the message", async () => {
    const { logger, logged } = createFakeLogger();
    const handler = createEvaluateIngestionHandler({
      evaluateIngestion,
      logger,
    });

    await expect(handler({ results: "all good" })).rejects.toMatchObject({
      name: "ZodError",
    });

    expect(logged()).toContain("ZodError");
  });

  it("rethrows an unexpected error and logs its class but not its message", async () => {
    const failure = new RangeError(FAILURE_MESSAGE);
    const { logger, logged } = createFakeLogger();
    const handler = createEvaluateIngestionHandler({
      evaluateIngestion: () => {
        throw failure;
      },
      logger,
    });

    await expect(handler({ results: [[], [], []] })).rejects.toBe(failure);

    expect(logged()).toContain("RangeError");
    expect(logged()).not.toContain("6d1b-distinctive");
  });
});

describe("reconcile-notifications worker", () => {
  it("logs that reconciliation was skipped and returns an empty object", async () => {
    const { logger, entries } = createFakeLogger();
    const handler = createReconcileNotificationsHandler({ logger });

    await expect(handler({ runDate: RUN_DATE })).resolves.toEqual({});

    expect(entries.map(({ level, event }) => ({ level, event }))).toEqual([
      { level: "info", event: "reconcile_notifications_skipped" },
    ]);
  });
});

describe("start-daily-workflow worker", () => {
  function setup(
    env: Record<string, string | undefined>,
    task: typeof startDailyWorkflow = startDailyWorkflow,
  ) {
    const startExecution = vi.fn(async () => {});
    const createStartExecution = vi.fn<
      (stateMachineArn: string) => typeof startExecution
    >(() => startExecution);
    const { logger, logged } = createFakeLogger();
    const handler = createStartDailyWorkflowHandler({
      env,
      createStartExecution,
      startDailyWorkflow: task,
      logger,
    });
    return { startExecution, createStartExecution, handler, logged };
  }

  it("builds the starter for the configured state machine and starts the day's execution", async () => {
    const { startExecution, createStartExecution, handler } = setup({
      STATE_MACHINE_ARN: STATE_MACHINE_ARN,
    });

    const result = await handler(SCHEDULED_EVENT);

    expect(createStartExecution).toHaveBeenCalledWith(STATE_MACHINE_ARN);
    expect(startExecution).toHaveBeenCalledWith({
      name: "daily-2026-12-23",
      input: { runDate: RUN_DATE },
    });
    expect(result).toEqual({
      executionName: "daily-2026-12-23",
      runDate: RUN_DATE,
      outcome: "started",
    });
  });

  it("treats an execution that already exists as success", async () => {
    const { startExecution, handler } = setup({
      STATE_MACHINE_ARN: STATE_MACHINE_ARN,
    });
    startExecution.mockRejectedValueOnce(new ExecutionAlreadyExistsError());

    await expect(handler(SCHEDULED_EVENT)).resolves.toMatchObject({
      outcome: "already_started",
    });
  });

  it.each([
    ["unset", undefined],
    ["empty", ""],
  ])(
    "rejects naming STATE_MACHINE_ARN before any client is built when it is %s",
    async (_name, value) => {
      const { createStartExecution, startExecution, handler } = setup({
        STATE_MACHINE_ARN: value,
      });

      await expect(handler(SCHEDULED_EVENT)).rejects.toThrow(
        /STATE_MACHINE_ARN/,
      );

      expect(createStartExecution).not.toHaveBeenCalled();
      expect(startExecution).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a missing scheduled time", {}],
    ["text that is not a time", { scheduledTime: "yesterday" }],
    ["null", null],
  ])("rejects %s without starting an execution", async (_name, event) => {
    const { startExecution, handler, logged } = setup({
      STATE_MACHINE_ARN: STATE_MACHINE_ARN,
    });

    await expect(handler(event)).rejects.toMatchObject({ name: "ZodError" });

    expect(startExecution).not.toHaveBeenCalled();
    expect(logged()).toContain("ZodError");
  });

  it("rethrows a Step Functions failure and logs its class but not its message", async () => {
    const failure = new TypeError(FAILURE_MESSAGE);
    const { startExecution, handler, logged } = setup({
      STATE_MACHINE_ARN: STATE_MACHINE_ARN,
    });
    startExecution.mockRejectedValueOnce(failure);

    await expect(handler(SCHEDULED_EVENT)).rejects.toBe(failure);

    expect(logged()).toContain("TypeError");
    expect(logged()).not.toContain("6d1b-distinctive");
  });

  it("logs the outcome for the run date", async () => {
    const { startExecution, handler, logged } = setup({
      STATE_MACHINE_ARN: STATE_MACHINE_ARN,
    });
    startExecution.mockRejectedValueOnce(new ExecutionAlreadyExistsError());

    await handler(SCHEDULED_EVENT);

    expect(logged()).toContain("already_started");
  });
});
