// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { EMBEDDING_DAILY_JOB_LIMIT } from "@/lib/config/parse-config";
import type { embedPendingJobs } from "@/lib/embeddings/embed-pending-jobs";
import { createEmbeddingHandler } from "@/workers/embedding";
import {
  createFakeLogger,
  createFakeRuntime,
  FIXED_NOW,
  SCHEDULER_EVENT,
} from "./fake-worker-runtime";

type EmbedResult = Awaited<ReturnType<typeof embedPendingJobs>>;

const PROVIDER_FAILURE_MESSAGE =
  "Bedrock rejected career text private-career-text-2b71";

function setup(outcome: EmbedResult | Error) {
  const runtime = createFakeRuntime();
  const embed = vi.fn<typeof embedPendingJobs>(async () => {
    if (outcome instanceof Error) throw outcome;
    return outcome;
  });
  const { logger, logged } = createFakeLogger();
  const handler = createEmbeddingHandler({
    loadRuntime: async () => runtime,
    embedPendingJobs: embed,
    logger,
  });
  return { runtime, embed, handler, logged };
}

describe("embedding worker", () => {
  it("embeds pending jobs with the runtime's database, embedder and clock within the daily limit", async () => {
    const { runtime, embed, handler } = setup({
      embedded: 3,
      skipped: 0,
      failed: false,
    });

    await handler(SCHEDULER_EVENT);

    expect(embed).toHaveBeenCalledTimes(1);
    const [deps, options] = embed.mock.calls[0];
    expect(deps).toEqual({
      db: runtime.db,
      embedder: runtime.embedder,
      now: FIXED_NOW,
    });
    expect(options).toEqual({ limit: EMBEDDING_DAILY_JOB_LIMIT });
  });

  it("returns the counts the service reports", async () => {
    const { handler } = setup({ embedded: 48, skipped: 2, failed: false });

    await expect(handler({})).resolves.toEqual({
      embedded: 48,
      skipped: 2,
      failed: false,
    });
  });

  it("logs the counts and rejects without provider text when the provider stopped the run", async () => {
    const stoppedRun = {
      embedded: 50,
      skipped: 3,
      failed: true,
      providerMessage: PROVIDER_FAILURE_MESSAGE,
    };
    const { handler, logged } = setup(stoppedRun);

    const failure = await handler({}).then(
      () => null,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(Error);
    expect(logged()).toContain("50");
    expect(logged()).not.toContain("private-career-text-2b71");
    if (failure instanceof Error) {
      expect(failure.message).not.toContain("private-career-text-2b71");
    }
  });

  it("rejects when the provider stopped the run", async () => {
    const { handler } = setup({ embedded: 0, skipped: 0, failed: true });

    await expect(handler({})).rejects.toThrow();
  });

  it.each([
    ["an empty event", {}],
    ["a scheduler event", SCHEDULER_EVENT],
  ])("accepts %s", async (_name, event) => {
    const { handler } = setup({ embedded: 0, skipped: 0, failed: false });

    await expect(handler(event)).resolves.toBeDefined();
  });

  it.each([
    ["a string", "embed now"],
    ["null", null],
  ])(
    "rejects %s as an event without embedding anything",
    async (_name, event) => {
      const { embed, handler } = setup({
        embedded: 0,
        skipped: 0,
        failed: false,
      });

      await expect(handler(event)).rejects.toThrow();

      expect(embed).not.toHaveBeenCalled();
    },
  );

  it("lets an unexpected error propagate and logs its class but not its message", async () => {
    const failure = new RangeError(PROVIDER_FAILURE_MESSAGE);
    const { handler, logged } = setup(failure);

    await expect(handler({})).rejects.toBe(failure);

    expect(logged()).toContain("RangeError");
    expect(logged()).not.toContain("private-career-text-2b71");
  });
});
