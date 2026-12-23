import { describe, expect, it, vi } from "vitest";
import { createStartExecution } from "@/lib/workflow/start-execution";
import { ExecutionAlreadyExistsError } from "@/lib/workflow/start-daily-workflow";

const STATE_MACHINE_ARN =
  "arn:aws:states:eu-west-2:123456789012:stateMachine:buzzscout-production-daily-workflow";
const EXECUTION = {
  name: "daily-2026-12-23",
  input: { runDate: "2026-12-23" },
};

function sdkError(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

function setup(send: (command: unknown) => Promise<unknown>) {
  const client = { send: vi.fn(send) };
  const startExecution = createStartExecution({
    client,
    stateMachineArn: STATE_MACHINE_ARN,
  });
  return { client, startExecution };
}

describe("createStartExecution", () => {
  it("sends one StartExecution command carrying only the state machine, execution name and JSON input", async () => {
    const { client, startExecution } = setup(async () => ({}));

    await startExecution(EXECUTION);

    expect(client.send).toHaveBeenCalledTimes(1);
    const [command] = client.send.mock.calls[0];
    expect(command).toHaveProperty("input", {
      stateMachineArn: STATE_MACHINE_ARN,
      name: "daily-2026-12-23",
      input: JSON.stringify({ runDate: "2026-12-23" }),
    });
  });

  it("maps the ExecutionAlreadyExists error to ExecutionAlreadyExistsError", async () => {
    const { startExecution } = setup(async () => {
      throw sdkError("ExecutionAlreadyExists", "Execution already exists");
    });

    await expect(startExecution(EXECUTION)).rejects.toBeInstanceOf(
      ExecutionAlreadyExistsError,
    );
  });

  it.each([
    ["a throttling error", "ThrottlingException"],
    ["an access error", "AccessDeniedException"],
    ["an invalid name", "InvalidName"],
    ["a service outage", "ServiceUnavailableException"],
  ])("lets %s propagate unchanged", async (_label, errorName) => {
    const failure = sdkError(errorName, "provider detail");
    const { startExecution } = setup(async () => {
      throw failure;
    });

    await expect(startExecution(EXECUTION)).rejects.toBe(failure);
  });

  it("does not turn a plain error that merely mentions the name into a duplicate", async () => {
    const failure = new Error("ExecutionAlreadyExists");
    const { startExecution } = setup(async () => {
      throw failure;
    });

    await expect(startExecution(EXECUTION)).rejects.toBe(failure);
  });
});
