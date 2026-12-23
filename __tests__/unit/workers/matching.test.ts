// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { executeSearchRun } from "@/lib/matching/execute-search-run";
import { createMatchingHandler } from "@/workers/matching";
import {
  createFakeLogger,
  createFakeRuntime,
  FIXED_NOW,
} from "./fake-worker-runtime";

const FIRST_RUN_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";
const SECOND_RUN_ID = "9a7c2d3f-5e1b-4a86-8b1d-3c4d5e6f7a82";
const THIRD_RUN_ID = "c3d4e5f6-7a8b-4c9d-8e0f-1a2b3c4d5e63";
const QUEUE_ARN = "arn:aws:sqs:eu-west-2:123456789012:buzzscout-matching";
const PRIVATE_BODY_MARKER = "private-body-marker-5d8e";
const PRIVATE_ERROR_MARKER = "private-error-detail-81ac";

type RunDeps = Parameters<typeof executeSearchRun>[0];

function record(messageId: string, body: string) {
  return {
    messageId,
    receiptHandle: `receipt-${messageId}`,
    body,
    attributes: { ApproximateReceiveCount: "1" },
    messageAttributes: {},
    md5OfBody: "00000000000000000000000000000000",
    eventSource: "aws:sqs",
    eventSourceARN: QUEUE_ARN,
    awsRegion: "eu-west-2",
  };
}

function runRecord(messageId: string, searchRunId: string) {
  return record(messageId, JSON.stringify({ searchRunId }));
}

function sqsEvent(records: ReturnType<typeof record>[]) {
  return { Records: records };
}

function completes(searchRunId: string) {
  return { searchRunId, status: "complete" as const };
}

function setup(
  run: typeof executeSearchRun = async (_deps, searchRunId) =>
    completes(searchRunId),
) {
  const runtime = createFakeRuntime();
  const execute = vi.fn<typeof executeSearchRun>(run);
  const fake = createFakeLogger();
  const handler = createMatchingHandler({
    loadRuntime: async () => runtime,
    executeSearchRun: execute,
    logger: fake.logger,
  });
  return { runtime, execute, handler, logged: fake.logged };
}

describe("matching worker", () => {
  it("executes each record's search run once with the runtime's collaborators", async () => {
    const { runtime, execute, handler } = setup();

    const result = await handler(
      sqsEvent([
        runRecord("message-1", FIRST_RUN_ID),
        runRecord("message-2", SECOND_RUN_ID),
      ]),
    );

    expect(result).toEqual({ batchItemFailures: [] });
    expect(execute).toHaveBeenCalledTimes(2);
    const [firstDeps, firstRunId] = execute.mock.calls[0];
    expect(firstRunId).toBe(FIRST_RUN_ID);
    expect(execute.mock.calls[1][1]).toBe(SECOND_RUN_ID);
    const deps: RunDeps = firstDeps;
    expect(deps.db).toBe(runtime.db);
    expect(deps.adapters).toBe(runtime.adapters);
    expect(deps.embedder).toBe(runtime.embedder);
    expect(deps.now()).toEqual(FIXED_NOW);
  });

  it("returns no failures for an empty batch and runs nothing", async () => {
    const { execute, handler } = setup();

    await expect(handler(sqsEvent([]))).resolves.toEqual({
      batchItemFailures: [],
    });

    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    ["is not JSON", "not json at all"],
    ["is empty", ""],
    ["is a JSON array", JSON.stringify([FIRST_RUN_ID])],
    ["has no search run id", JSON.stringify({})],
    ["has an id that is not a UUID", JSON.stringify({ searchRunId: "run-1" })],
    [
      "carries more than the id",
      JSON.stringify({
        searchRunId: FIRST_RUN_ID,
        criteria: { roles: ["Engineer"] },
      }),
    ],
  ])(
    "reports a record whose body %s as failed and still runs the others",
    async (_name, body) => {
      const { execute, handler } = setup();

      const result = await handler(
        sqsEvent([
          record("bad-message", body),
          runRecord("good-message", SECOND_RUN_ID),
        ]),
      );

      expect(result).toEqual({
        batchItemFailures: [{ itemIdentifier: "bad-message" }],
      });
      expect(execute).toHaveBeenCalledTimes(1);
      expect(execute.mock.calls[0][1]).toBe(SECOND_RUN_ID);
    },
  );

  it("reports a record whose run rejects and still runs the others", async () => {
    const { execute, handler } = setup(async (_deps, searchRunId) => {
      if (searchRunId === SECOND_RUN_ID) throw new Error("database down");
      return completes(searchRunId);
    });

    const result = await handler(
      sqsEvent([
        runRecord("message-1", FIRST_RUN_ID),
        runRecord("message-2", SECOND_RUN_ID),
        runRecord("message-3", THIRD_RUN_ID),
      ]),
    );

    expect(result).toEqual({
      batchItemFailures: [{ itemIdentifier: "message-2" }],
    });
    expect(execute).toHaveBeenCalledTimes(3);
  });

  it("lists several failures in the order the records arrived", async () => {
    const { handler } = setup(async () => {
      throw new Error("database down");
    });

    const result = await handler(
      sqsEvent([
        runRecord("message-1", FIRST_RUN_ID),
        record("message-2", "not json"),
        runRecord("message-3", THIRD_RUN_ID),
      ]),
    );

    expect(result.batchItemFailures.map((item) => item.itemIdentifier)).toEqual(
      ["message-1", "message-2", "message-3"],
    );
  });

  it.each(["failed", "superseded"] as const)(
    "does not retry a record whose run finished as %s",
    async (status) => {
      const { handler } = setup(async (_deps, searchRunId) => ({
        searchRunId,
        status,
      }));

      await expect(
        handler(sqsEvent([runRecord("message-1", FIRST_RUN_ID)])),
      ).resolves.toEqual({ batchItemFailures: [] });
    },
  );

  it("runs one record at a time", async () => {
    let inFlight = 0;
    let peak = 0;
    const { handler } = setup(async (_deps, searchRunId) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return completes(searchRunId);
    });

    await handler(
      sqsEvent([
        runRecord("message-1", FIRST_RUN_ID),
        runRecord("message-2", SECOND_RUN_ID),
        runRecord("message-3", THIRD_RUN_ID),
      ]),
    );

    expect(peak).toBe(1);
  });

  it("logs the run id and error class of a failed run but not its message or the record body", async () => {
    const { handler, logged } = setup(async () => {
      throw new TypeError(PRIVATE_ERROR_MARKER);
    });

    await handler(
      sqsEvent([
        runRecord("message-1", FIRST_RUN_ID),
        record(
          "message-2",
          JSON.stringify({ searchRunId: "x", note: PRIVATE_BODY_MARKER }),
        ),
      ]),
    );

    expect(logged()).toContain(FIRST_RUN_ID);
    expect(logged()).toContain("TypeError");
    expect(logged()).not.toContain(PRIVATE_ERROR_MARKER);
    expect(logged()).not.toContain(PRIVATE_BODY_MARKER);
  });

  it.each([
    ["no Records", {}],
    ["a null event", null],
    ["a string", "run it"],
    ["Records that are not a list", { Records: "message-1" }],
    ["a record without a message id", { Records: [{ body: "{}" }] }],
  ])(
    "rejects an event with %s without running anything",
    async (_name, event) => {
      const { execute, handler } = setup();

      await expect(handler(event)).rejects.toThrow();

      expect(execute).not.toHaveBeenCalled();
    },
  );

  it("rejects the whole batch when the runtime cannot be loaded", async () => {
    const execute = vi.fn<typeof executeSearchRun>();
    const { logger } = createFakeLogger();
    const handler = createMatchingHandler({
      loadRuntime: async () => {
        throw new Error("Missing secrets: DATABASE_URL");
      },
      executeSearchRun: execute,
      logger,
    });

    await expect(
      handler(sqsEvent([runRecord("message-1", FIRST_RUN_ID)])),
    ).rejects.toThrow("Missing secrets");

    expect(execute).not.toHaveBeenCalled();
  });
});
