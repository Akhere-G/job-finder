// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  embedJobs,
  listEmbeddingBatches,
} from "@/lib/workflow/embedding-tasks";
import { extractJobInsightsStage } from "@/lib/workflow/extract-job-insights";
import { ingestBoard } from "@/lib/workflow/ingest-board";
import { prepareDailyRun } from "@/lib/workflow/prepare-daily-run";
import { runDailyMatch } from "@/lib/workflow/run-daily-match";
import { summariseDailyRun } from "@/lib/workflow/summarise-daily-run";
import type { Logger } from "@/lib/logging/logger";
import { createEmbedJobsHandler } from "@/workers/embed-jobs";
import { createExtractJobInsightsHandler } from "@/workers/extract-job-insights";
import { createIngestBoardHandler } from "@/workers/ingest-board";
import { createListEmbeddingBatchesHandler } from "@/workers/list-embedding-batches";
import { createPrepareDailyRunHandler } from "@/workers/prepare-daily-run";
import { createRunDailyMatchHandler } from "@/workers/run-daily-match";
import { createSummariseDailyRunHandler } from "@/workers/summarise-daily-run";
import type { WorkerRuntime } from "@/workers/runtime/worker-runtime";
import {
  createFakeLogger,
  createFakeRuntime,
  FIXED_NOW,
} from "./fake-worker-runtime";

const RUN_DATE = "2026-12-23";
const BOARD_ID = "5a1f0c6e-3f0a-4d3e-9a55-8d3b0d1c7a01";
const USER_ID = "7b2e1d7f-4a1b-4e4f-8b66-9e4c1e2d8b02";
const JOB_ID = "9c3f2e80-5b2c-4f50-9c77-0f5d2f3e9c03";
const CONNECTION_FAILURE_MESSAGE =
  "connect ECONNREFUSED db.internal:5432 marker-8e4a-distinctive";

type HandlerFactoryDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  logger: Logger;
};

type FailingTask = () => Promise<never>;

type WorkflowHandlerCase = {
  name: string;
  event: unknown;
  invalidEvent: unknown;
  withRealTask: (
    deps: HandlerFactoryDeps,
  ) => (event: unknown) => Promise<unknown>;
  withTask: (
    deps: HandlerFactoryDeps,
    task: FailingTask,
  ) => (event: unknown) => Promise<unknown>;
};

const CASES: WorkflowHandlerCase[] = [
  {
    name: "prepare-daily-run",
    event: { runDate: RUN_DATE },
    invalidEvent: { runDate: "23/12/2026" },
    withRealTask: (deps) =>
      createPrepareDailyRunHandler({ ...deps, prepareDailyRun }),
    withTask: (deps, task) =>
      createPrepareDailyRunHandler({ ...deps, prepareDailyRun: task }),
  },
  {
    name: "ingest-board",
    event: { boardId: BOARD_ID, runDate: RUN_DATE },
    invalidEvent: { boardId: "not-an-id", runDate: RUN_DATE },
    withRealTask: (deps) => createIngestBoardHandler({ ...deps, ingestBoard }),
    withTask: (deps, task) =>
      createIngestBoardHandler({ ...deps, ingestBoard: task }),
  },
  {
    name: "list-embedding-batches",
    event: {},
    invalidEvent: null,
    withRealTask: (deps) =>
      createListEmbeddingBatchesHandler({ ...deps, listEmbeddingBatches }),
    withTask: (deps, task) =>
      createListEmbeddingBatchesHandler({
        ...deps,
        listEmbeddingBatches: task,
      }),
  },
  {
    name: "extract-job-insights",
    event: {},
    invalidEvent: null,
    withRealTask: (deps) =>
      createExtractJobInsightsHandler({ ...deps, extractJobInsightsStage }),
    withTask: (deps, task) =>
      createExtractJobInsightsHandler({
        ...deps,
        extractJobInsightsStage: task,
      }),
  },
  {
    name: "embed-jobs",
    event: { jobIds: [JOB_ID] },
    invalidEvent: { jobIds: [] },
    withRealTask: (deps) => createEmbedJobsHandler({ ...deps, embedJobs }),
    withTask: (deps, task) =>
      createEmbedJobsHandler({ ...deps, embedJobs: task }),
  },
  {
    name: "run-daily-match",
    event: { userId: USER_ID, runDate: RUN_DATE },
    invalidEvent: { userId: USER_ID, runDate: "tomorrow" },
    withRealTask: (deps) =>
      createRunDailyMatchHandler({
        ...deps,
        runDailyMatch,
        loadQueue: () => ({ publishDigestRequest: async () => undefined }),
      }),
    withTask: (deps, task) =>
      createRunDailyMatchHandler({
        ...deps,
        runDailyMatch: task,
        loadQueue: () => ({ publishDigestRequest: async () => undefined }),
      }),
  },
  {
    name: "summarise-daily-run",
    event: { runDate: RUN_DATE },
    invalidEvent: { runDate: "23/12/2026" },
    withRealTask: (deps) =>
      createSummariseDailyRunHandler({ ...deps, summariseDailyRun }),
    withTask: (deps, task) =>
      createSummariseDailyRunHandler({ ...deps, summariseDailyRun: task }),
  },
];

describe("prepare-daily-run worker", () => {
  it("passes the payload to prepareDailyRun with only the runtime's database and clock", async () => {
    const runtime = createFakeRuntime();
    const prepared = {
      runDate: RUN_DATE,
      boardIdsByProvider: { greenhouse: [BOARD_ID], lever: [], ashby: [] },
      userIds: [USER_ID],
      failedOnDemandRuns: 0,
    };
    const task = vi.fn<typeof prepareDailyRun>(async () => prepared);
    const { logger } = createFakeLogger();
    const handler = createPrepareDailyRunHandler({
      loadRuntime: async () => runtime,
      prepareDailyRun: task,
      logger,
    });
    const event = { runDate: RUN_DATE };

    const result = await handler(event);

    expect(result).toBe(prepared);
    const [deps, input] = task.mock.calls[0];
    expect(deps.db).toBe(runtime.db);
    expect(deps.now()).toEqual(FIXED_NOW);
    expect(Object.keys(deps).toSorted()).toEqual(["db", "now"]);
    expect(input).toBe(event);
  });
});

describe("extract-job-insights worker", () => {
  it("passes the runtime's insight model and logs a model failure by its code", async () => {
    const insightModel = { submit: async () => ({}) };
    const runtime = createFakeRuntime({ insightModel });
    const outcome = {
      extracted: 3,
      invalidOutputs: 1,
      outcome: "model_failed" as const,
      errorCode: "throttled",
    };
    const task = vi.fn<typeof extractJobInsightsStage>(async () => outcome);
    const { logger, entries } = createFakeLogger();
    const handler = createExtractJobInsightsHandler({
      loadRuntime: async () => runtime,
      extractJobInsightsStage: task,
      logger,
    });

    const result = await handler({});

    expect(result).toBe(outcome);
    const [deps] = task.mock.calls[0];
    expect(deps.model).toBe(insightModel);
    expect(deps.db).toBe(runtime.db);
    expect(entries.map(({ level, event }) => `${level}:${event}`)).toEqual([
      "error:job_insights_model_failed",
      "info:job_insights_extracted",
    ]);
  });
});

describe("ingest-board worker", () => {
  it("passes the payload to ingestBoard with the runtime's database, adapters and clock", async () => {
    const runtime = createFakeRuntime();
    const ingested = {
      boardId: BOARD_ID,
      outcome: "refreshed" as const,
      jobsUpserted: 12,
      jobsClosed: 1,
      jobsFiltered: 0,
      jobsDeleted: 0,
    };
    const task = vi.fn<typeof ingestBoard>(async () => ingested);
    const { logger } = createFakeLogger();
    const handler = createIngestBoardHandler({
      loadRuntime: async () => runtime,
      ingestBoard: task,
      logger,
    });
    const event = { boardId: BOARD_ID, runDate: RUN_DATE };

    const result = await handler(event);

    expect(result).toBe(ingested);
    const [deps, input] = task.mock.calls[0];
    expect(deps.db).toBe(runtime.db);
    expect(deps.adapters).toBe(runtime.adapters);
    expect(deps.now()).toEqual(FIXED_NOW);
    expect(Object.keys(deps).toSorted()).toEqual(["adapters", "db", "now"]);
    expect(input).toBe(event);
  });

  it("returns a failed board outcome instead of throwing so the other boards carry on", async () => {
    const runtime = createFakeRuntime();
    const failedBoard = {
      boardId: BOARD_ID,
      outcome: "failed" as const,
      jobsUpserted: 0,
      jobsClosed: 0,
      jobsFiltered: 0,
      jobsDeleted: 0,
    };
    const { logger } = createFakeLogger();
    const handler = createIngestBoardHandler({
      loadRuntime: async () => runtime,
      ingestBoard: async () => failedBoard,
      logger,
    });

    await expect(
      handler({ boardId: BOARD_ID, runDate: RUN_DATE }),
    ).resolves.toEqual(failedBoard);
  });
});

describe("list-embedding-batches worker", () => {
  it("lists batches with only the runtime's database and clock", async () => {
    const runtime = createFakeRuntime();
    const listed = { batches: [[JOB_ID]] };
    const task = vi.fn<typeof listEmbeddingBatches>(async () => listed);
    const { logger } = createFakeLogger();
    const handler = createListEmbeddingBatchesHandler({
      loadRuntime: async () => runtime,
      listEmbeddingBatches: task,
      logger,
    });

    const result = await handler({});

    expect(result).toBe(listed);
    const [deps] = task.mock.calls[0];
    expect(deps.db).toBe(runtime.db);
    expect(deps.now()).toEqual(FIXED_NOW);
    expect(Object.keys(deps).toSorted()).toEqual(["db", "now"]);
  });
});

describe("embed-jobs worker", () => {
  it("passes the job IDs to embedJobs with the runtime's database, embedder and clock", async () => {
    const runtime = createFakeRuntime();
    const embedded = { embedded: 1, skipped: 0 };
    const task = vi.fn<typeof embedJobs>(async () => embedded);
    const { logger } = createFakeLogger();
    const handler = createEmbedJobsHandler({
      loadRuntime: async () => runtime,
      embedJobs: task,
      logger,
    });
    const event = { jobIds: [JOB_ID] };

    const result = await handler(event);

    expect(result).toBe(embedded);
    const [deps, input] = task.mock.calls[0];
    expect(deps.db).toBe(runtime.db);
    expect(deps.embedder).toBe(runtime.embedder);
    expect(deps.now()).toEqual(FIXED_NOW);
    expect(Object.keys(deps).toSorted()).toEqual(["db", "embedder", "now"]);
    expect(input).toBe(event);
  });
});

describe("run-daily-match worker", () => {
  const MATCH_RUN_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";
  const event = { userId: USER_ID, runDate: RUN_DATE };
  const COMPLETE = {
    matchRunId: MATCH_RUN_ID,
    status: "complete" as const,
    notificationEligible: true,
  };

  function setup(
    outcome: Awaited<ReturnType<typeof runDailyMatch>> = COMPLETE,
    publish: (matchRunId: string) => Promise<void> = async () => undefined,
    runtime = createFakeRuntime(),
  ) {
    const task = vi.fn<typeof runDailyMatch>(async () => outcome);
    const publishDigestRequest = vi.fn(publish);
    const fake = createFakeLogger();
    const handler = createRunDailyMatchHandler({
      loadRuntime: async () => runtime,
      runDailyMatch: task,
      loadQueue: () => ({ publishDigestRequest }),
      logger: fake.logger,
    });
    return { runtime, task, handler, publishDigestRequest, ...fake };
  }

  it("passes the payload to runDailyMatch with the runtime's database, matching embedder and clock", async () => {
    const { runtime, task, handler } = setup();

    await expect(handler(event)).resolves.toBe(COMPLETE);

    const [deps, input] = task.mock.calls[0];
    expect(deps.db).toBe(runtime.db);
    expect(deps.embedder).toBe(runtime.matchingEmbedder);
    expect(deps.now()).toEqual(FIXED_NOW);
    expect(input).toBe(event);
  });

  it("matches without an embedder when the runtime ranks by rules only", async () => {
    const { task, handler } = setup(
      COMPLETE,
      undefined,
      createFakeRuntime({ matchingEmbedder: undefined }),
    );

    await handler(event);

    expect(task.mock.calls[0][0].embedder).toBeUndefined();
  });

  it("asks for today's digest only after a complete match for someone who gets digests", async () => {
    const complete = setup();
    const digestsOff = setup({ ...COMPLETE, notificationEligible: false });
    const skipped = setup({
      matchRunId: null,
      status: "no_profile",
      notificationEligible: false,
    });

    await complete.handler(event);
    await digestsOff.handler(event);
    await skipped.handler(event);

    expect(complete.publishDigestRequest.mock.calls).toEqual([[MATCH_RUN_ID]]);
    expect(digestsOff.publishDigestRequest).not.toHaveBeenCalled();
    expect(skipped.publishDigestRequest).not.toHaveBeenCalled();
  });

  it("still succeeds and logs the failure when the digest request cannot be published, leaving it to reconciliation", async () => {
    const { handler, entries, logged } = setup(COMPLETE, async () => {
      throw new TypeError("queue down marker-41ac-distinctive");
    });

    await expect(handler(event)).resolves.toBe(COMPLETE);

    expect(entries).toContainEqual(
      expect.objectContaining({
        level: "error",
        event: "digest_request_publish_failed",
      }),
    );
    expect(logged()).toContain("TypeError");
    expect(logged()).not.toContain("41ac-distinctive");
  });

  it("rethrows a match still in progress so Step Functions retries it", async () => {
    const inProgress = new Error("Daily match is still in progress");
    const handler = createRunDailyMatchHandler({
      loadRuntime: async () => createFakeRuntime(),
      runDailyMatch: async () => {
        throw inProgress;
      },
      loadQueue: () => ({ publishDigestRequest: async () => undefined }),
      logger: createFakeLogger().logger,
    });

    await expect(handler(event)).rejects.toBe(inProgress);
  });
});

describe("summarise-daily-run worker", () => {
  it("passes the payload to summariseDailyRun with only the runtime's database", async () => {
    const runtime = createFakeRuntime();
    const summary = {
      runDate: RUN_DATE,
      matches: { pending: 0, running: 0, complete: 3, failed: 0 },
    };
    const task = vi.fn<typeof summariseDailyRun>(async () => summary);
    const { logger } = createFakeLogger();
    const handler = createSummariseDailyRunHandler({
      loadRuntime: async () => runtime,
      summariseDailyRun: task,
      logger,
    });
    const event = { runDate: RUN_DATE, ingestion: null };

    const result = await handler(event);

    expect(result).toBe(summary);
    const [deps, input] = task.mock.calls[0];
    expect(deps.db).toBe(runtime.db);
    expect(Object.keys(deps)).toEqual(["db"]);
    expect(input).toBe(event);
  });
});

describe.each(CASES)("$name worker failure handling", (workflowCase) => {
  it("rethrows the task's error and logs its class but not its message", async () => {
    const failure = new TypeError(CONNECTION_FAILURE_MESSAGE);
    const { logger, logged } = createFakeLogger();
    const handler = workflowCase.withTask(
      { loadRuntime: async () => createFakeRuntime(), logger },
      async () => {
        throw failure;
      },
    );

    await expect(handler(workflowCase.event)).rejects.toBe(failure);

    expect(logged()).toContain("TypeError");
    expect(logged()).not.toContain("8e4a-distinctive");
  });

  it("rejects without running the task when the runtime cannot be loaded", async () => {
    const task = vi.fn<FailingTask>();
    const { logger } = createFakeLogger();
    const handler = workflowCase.withTask(
      {
        loadRuntime: async () => {
          throw new Error("SSM_PARAMETER_PREFIX is not set.");
        },
        logger,
      },
      task,
    );

    await expect(handler(workflowCase.event)).rejects.toThrow(
      "SSM_PARAMETER_PREFIX",
    );

    expect(task).not.toHaveBeenCalled();
  });

  it("rejects an invalid payload with a validation error before the unreachable database is used", async () => {
    const { logger, logged } = createFakeLogger();
    const handler = workflowCase.withRealTask({
      loadRuntime: async () => createFakeRuntime(),
      logger,
    });

    await expect(handler(workflowCase.invalidEvent)).rejects.toMatchObject({
      name: "ZodError",
    });

    expect(logged()).toContain("ZodError");
  });
});
