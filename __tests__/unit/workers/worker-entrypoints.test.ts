// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handler as embedJobsHandler } from "@/workers/embed-jobs";
import { handler as embeddingHandler } from "@/workers/embedding";
import { handler as evaluateIngestionHandler } from "@/workers/evaluate-ingestion";
import { handler as ingestBoardHandler } from "@/workers/ingest-board";
import { handler as ingestionHandler } from "@/workers/ingestion";
import { handler as listEmbeddingBatchesHandler } from "@/workers/list-embedding-batches";
import { handler as matchingHandler } from "@/workers/matching";
import { handler as notificationHandler } from "@/workers/notification";
import { handler as retentionHandler } from "@/workers/retention";
import { handler as prepareDailyRunHandler } from "@/workers/prepare-daily-run";
import { handler as reconcileNotificationsHandler } from "@/workers/reconcile-notifications";
import { handler as runScheduledSearchHandler } from "@/workers/run-scheduled-search";
import { handler as startDailyWorkflowHandler } from "@/workers/start-daily-workflow";
import { handler as summariseDailyRunHandler } from "@/workers/summarise-daily-run";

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
const RUN_DATE = "2026-12-23";
const BOARD_ID = "5a1f0c6e-3f0a-4d3e-9a55-8d3b0d1c7a01";
const SAVED_SEARCH_ID = "7b2e1d7f-4a1b-4e4f-8b66-9e4c1e2d8b02";
const JOB_ID = "9c3f2e80-5b2c-4f50-9c77-0f5d2f3e9c03";
const EMPTY_INGESTION_RESULTS = { results: [[], [], []] };
const STARTER_EVENT = { scheduledTime: "2026-12-23T05:00:00Z" };

describe("worker entry points", () => {
  let previousPrefix: string | undefined;
  let previousStateMachineArn: string | undefined;

  beforeEach(() => {
    previousPrefix = process.env.SSM_PARAMETER_PREFIX;
    previousStateMachineArn = process.env.STATE_MACHINE_ARN;
    delete process.env.SSM_PARAMETER_PREFIX;
    delete process.env.STATE_MACHINE_ARN;
  });

  afterEach(() => {
    if (previousPrefix === undefined) {
      delete process.env.SSM_PARAMETER_PREFIX;
    } else {
      process.env.SSM_PARAMETER_PREFIX = previousPrefix;
    }
    if (previousStateMachineArn === undefined) {
      delete process.env.STATE_MACHINE_ARN;
    } else {
      process.env.STATE_MACHINE_ARN = previousStateMachineArn;
    }
  });

  it.each([
    ["ingestion", ingestionHandler, SCHEDULER_EVENT],
    ["embedding", embeddingHandler, SCHEDULER_EVENT],
    ["matching", matchingHandler, SQS_EVENT],
    ["notification", notificationHandler, SQS_EVENT],
    ["retention", retentionHandler, SCHEDULER_EVENT],
    [
      "reconcile-notifications",
      reconcileNotificationsHandler,
      { runDate: RUN_DATE },
    ],
    ["prepare-daily-run", prepareDailyRunHandler, { runDate: RUN_DATE }],
    [
      "ingest-board",
      ingestBoardHandler,
      { boardId: BOARD_ID, runDate: RUN_DATE },
    ],
    ["list-embedding-batches", listEmbeddingBatchesHandler, {}],
    ["embed-jobs", embedJobsHandler, { jobIds: [JOB_ID] }],
    [
      "run-scheduled-search",
      runScheduledSearchHandler,
      { savedSearchId: SAVED_SEARCH_ID, runDate: RUN_DATE },
    ],
    [
      "summarise-daily-run",
      summariseDailyRunHandler,
      { runDate: RUN_DATE, ingestion: null },
    ],
  ])(
    "%s exports a handler that fails on the missing SSM_PARAMETER_PREFIX before any network call",
    async (_name, handler, event) => {
      expect(typeof handler).toBe("function");

      await expect(handler(event)).rejects.toThrow(/SSM_PARAMETER_PREFIX/);
    },
  );

  it("evaluate-ingestion runs without SSM_PARAMETER_PREFIX because it needs no runtime", async () => {
    await expect(
      evaluateIngestionHandler(EMPTY_INGESTION_RESULTS),
    ).resolves.toMatchObject({ majorOutage: false, totalBoards: 0 });
  });

  it("start-daily-workflow fails on the missing STATE_MACHINE_ARN before any network call", async () => {
    expect(typeof startDailyWorkflowHandler).toBe("function");

    await expect(startDailyWorkflowHandler(STARTER_EVENT)).rejects.toThrow(
      /STATE_MACHINE_ARN/,
    );
  });
});
