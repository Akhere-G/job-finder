// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { embedPendingJobs } from "@/lib/embeddings/embed-pending-jobs";
import type { refreshStaleBoards } from "@/lib/jobs/refresh-board";
import { createEmbeddingHandler } from "@/workers/embedding";
import { createIngestionHandler } from "@/workers/ingestion";
import { createFakeLogger, createFakeRuntime } from "./fake-worker-runtime";

const RUN_DATE = "2026-12-23";
const EXECUTION_ID = "daily-2026-12-23";
const WORKFLOW_EVENT = { runDate: RUN_DATE, executionId: EXECUTION_ID };

function entriesFor(fake: ReturnType<typeof createFakeLogger>, event: string) {
  return fake.entries.filter((entry) => entry.event === event);
}

function ingestionWith(
  results: Map<string, "refreshed" | "failed" | "lease_lost">,
) {
  const outcomes = new Map(
    [...results].map(([boardId, result]) => [
      boardId,
      {
        result,
        jobsUpserted: 0,
        jobsClosed: 0,
        jobsFiltered: 0,
        jobsDeleted: 0,
      },
    ]),
  );
  const fake = createFakeLogger();
  const handler = createIngestionHandler({
    loadRuntime: async () => createFakeRuntime(),
    refreshStaleBoards: vi.fn<typeof refreshStaleBoards>(async () => outcomes),
    logger: fake.logger,
  });
  return { fake, handler };
}

describe("ingestion logs", () => {
  it("carries the run date and execution id from the workflow event on every line", async () => {
    const { fake, handler } = ingestionWith(
      new Map([["board-1", "refreshed"]]),
    );

    await handler(WORKFLOW_EVENT);

    expect(fake.entries.length).toBeGreaterThan(0);
    for (const entry of fake.entries) {
      expect(entry.details).toMatchObject({
        runDate: RUN_DATE,
        executionId: EXECUTION_ID,
      });
    }
  });

  it("logs one line per board with its id and how it ended", async () => {
    const { fake, handler } = ingestionWith(
      new Map([
        ["board-1", "refreshed"],
        ["board-2", "failed"],
      ]),
    );

    await handler(WORKFLOW_EVENT);

    expect(
      entriesFor(fake, "board_refresh_result").map((entry) => entry.details),
    ).toMatchObject([
      { boardId: "board-1", outcome: "refreshed" },
      { boardId: "board-2", outcome: "failed" },
    ]);
  });

  it("logs a major outage when at least half of the claimed boards failed", async () => {
    const { fake, handler } = ingestionWith(
      new Map([
        ["board-1", "failed"],
        ["board-2", "refreshed"],
      ]),
    );

    await handler(WORKFLOW_EVENT);

    expect(entriesFor(fake, "major_outage")).toHaveLength(1);
    expect(entriesFor(fake, "major_outage")[0].level).toBe("error");
    expect(entriesFor(fake, "major_outage")[0].details).toMatchObject({
      totalBoards: 2,
      failedBoards: 1,
    });
  });

  it("logs no outage when fewer than half failed or nothing was claimed", async () => {
    const mostlyFine = ingestionWith(
      new Map([
        ["board-1", "failed"],
        ["board-2", "refreshed"],
        ["board-3", "refreshed"],
      ]),
    );
    const nothingClaimed = ingestionWith(new Map());

    await mostlyFine.handler({});
    await nothingClaimed.handler({});

    expect(entriesFor(mostlyFine.fake, "major_outage")).toHaveLength(0);
    expect(entriesFor(nothingClaimed.fake, "major_outage")).toHaveLength(0);
  });

  it("works without a run date in the event", async () => {
    const { fake, handler } = ingestionWith(new Map());

    await handler({});

    for (const entry of fake.entries) {
      expect(entry.details).not.toHaveProperty("runDate");
    }
  });
});

describe("embedding logs", () => {
  it("carries the run date and execution id on the result and on a failure", async () => {
    const fake = createFakeLogger();
    const embed = vi
      .fn<typeof embedPendingJobs>()
      .mockResolvedValueOnce({ embedded: 3, skipped: 1, failed: false })
      .mockResolvedValueOnce({ embedded: 0, skipped: 0, failed: true });
    const handler = createEmbeddingHandler({
      loadRuntime: async () => createFakeRuntime(),
      embedPendingJobs: embed,
      logger: fake.logger,
    });

    await handler(WORKFLOW_EVENT);
    await expect(handler(WORKFLOW_EVENT)).rejects.toThrow();

    expect(fake.entries.length).toBeGreaterThan(1);
    for (const entry of fake.entries) {
      expect(entry.details).toMatchObject({
        runDate: RUN_DATE,
        executionId: EXECUTION_ID,
      });
    }
  });
});
