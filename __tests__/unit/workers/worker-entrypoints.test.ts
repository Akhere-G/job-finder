// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handler as embeddingHandler } from "@/workers/embedding";
import { handler as ingestionHandler } from "@/workers/ingestion";
import { handler as matchingHandler } from "@/workers/matching";

const SQS_EVENT = {
  Records: [
    {
      messageId: "message-1",
      body: JSON.stringify({
        searchRunId: "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51",
      }),
    },
  ],
};
const SCHEDULER_EVENT = { "detail-type": "Scheduled Event" };

describe("worker entry points", () => {
  let previousPrefix: string | undefined;

  beforeEach(() => {
    previousPrefix = process.env.SSM_PARAMETER_PREFIX;
    delete process.env.SSM_PARAMETER_PREFIX;
  });

  afterEach(() => {
    if (previousPrefix === undefined) {
      delete process.env.SSM_PARAMETER_PREFIX;
    } else {
      process.env.SSM_PARAMETER_PREFIX = previousPrefix;
    }
  });

  it.each([
    ["ingestion", ingestionHandler, SCHEDULER_EVENT],
    ["embedding", embeddingHandler, SCHEDULER_EVENT],
    ["matching", matchingHandler, SQS_EVENT],
  ])(
    "%s exports a handler that fails on the missing SSM_PARAMETER_PREFIX before any network call",
    async (_name, handler, event) => {
      expect(typeof handler).toBe("function");

      await expect(handler(event)).rejects.toThrow(/SSM_PARAMETER_PREFIX/);
    },
  );
});
