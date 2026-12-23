import { describe, expect, it, vi } from "vitest";
import {
  ExecutionAlreadyExistsError,
  startDailyWorkflow,
} from "../../../lib/workflow/start-daily-workflow";

type Execution = { name: string; input: { runDate: string } };

const SPRING_CHANGE_TIMES = [
  "2026-03-29T04:00:00.000Z",
  "2026-03-29T04:00:05.000Z",
  "2026-03-29T04:00:09.000Z",
];
const AUTUMN_CHANGE_TIMES = [
  "2026-10-25T05:00:00.000Z",
  "2026-10-25T05:00:04.000Z",
  "2026-10-25T05:00:08.000Z",
];

function fakeStepFunctions() {
  const started = new Map<string, Execution>();
  const startExecution = vi.fn(async (execution: Execution) => {
    if (started.has(execution.name)) throw new ExecutionAlreadyExistsError();
    started.set(execution.name, execution);
  });
  return { started, startExecution };
}

describe("startDailyWorkflow", () => {
  it("starts one execution named after the London run date with only the run date as input", async () => {
    const { started, startExecution } = fakeStepFunctions();

    const result = await startDailyWorkflow(
      { startExecution },
      { scheduledTime: "2026-12-22T05:00:00.000Z" },
    );

    expect(result).toEqual({
      executionName: "daily-2026-12-22",
      runDate: "2026-12-22",
      outcome: "started",
    });
    expect([...started.values()]).toEqual([
      { name: "daily-2026-12-22", input: { runDate: "2026-12-22" } },
    ]);
  });

  it("starts no second execution when the same trigger repeats", async () => {
    const { started, startExecution } = fakeStepFunctions();
    const event = { scheduledTime: "2026-12-22T05:00:00.000Z" };

    const first = await startDailyWorkflow({ startExecution }, event);
    const second = await startDailyWorkflow({ startExecution }, event);

    expect(first.outcome).toBe("started");
    expect(second).toEqual({
      executionName: "daily-2026-12-22",
      runDate: "2026-12-22",
      outcome: "already_started",
    });
    expect(started.size).toBe(1);
  });

  it.each([
    ["spring", SPRING_CHANGE_TIMES, "daily-2026-03-29"],
    ["autumn", AUTUMN_CHANGE_TIMES, "daily-2026-10-25"],
  ])(
    "uses one execution name on the %s clock change day",
    async (_season, scheduledTimes, expectedName) => {
      const { started, startExecution } = fakeStepFunctions();
      const outcomes: string[] = [];

      for (const scheduledTime of scheduledTimes) {
        const result = await startDailyWorkflow(
          { startExecution },
          { scheduledTime },
        );
        outcomes.push(result.outcome);
        expect(result.executionName).toBe(expectedName);
      }

      expect([...started.keys()]).toEqual([expectedName]);
      expect(outcomes).toEqual([
        "started",
        "already_started",
        "already_started",
      ]);
    },
  );

  it("treats two instants on the same London date as one run even when UTC dates differ", async () => {
    const { started, startExecution } = fakeStepFunctions();

    await startDailyWorkflow(
      { startExecution },
      { scheduledTime: "2026-06-30T23:30:00.000Z" },
    );
    await startDailyWorkflow(
      { startExecution },
      { scheduledTime: "2026-07-01T10:00:00.000Z" },
    );

    expect([...started.keys()]).toEqual(["daily-2026-07-01"]);
  });

  it("rethrows any other start failure", async () => {
    const failure = new Error("Step Functions is unavailable");
    const startExecution = vi.fn().mockRejectedValue(failure);

    await expect(
      startDailyWorkflow(
        { startExecution },
        { scheduledTime: "2026-12-22T05:00:00.000Z" },
      ),
    ).rejects.toBe(failure);
  });

  it.each([
    ["no scheduled time", {}],
    ["a scheduled time that is not an instant", { scheduledTime: "tomorrow" }],
    ["a numeric scheduled time", { scheduledTime: 1766379600000 }],
    ["no event", undefined],
  ])("starts nothing for %s", async (_description, event) => {
    const { startExecution } = fakeStepFunctions();

    await expect(
      startDailyWorkflow({ startExecution }, event),
    ).rejects.toThrow();

    expect(startExecution).not.toHaveBeenCalled();
  });
});
