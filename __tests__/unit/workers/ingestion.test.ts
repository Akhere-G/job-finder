// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { BOARD_FRESHNESS_HOURS } from "@/lib/config/parse-config";
import type {
  refreshStaleBoards,
  RefreshResult,
} from "@/lib/jobs/refresh-board";
import { createIngestionHandler } from "@/workers/ingestion";
import {
  createFakeLogger,
  createFakeRuntime,
  FIXED_NOW,
  SCHEDULER_EVENT,
} from "./fake-worker-runtime";

type RefreshResults = Awaited<ReturnType<typeof refreshStaleBoards>>;
type Outcomes = [string, RefreshResult][];

function outcomesOf(entries: Outcomes): RefreshResults {
  return new Map(
    entries.map(([boardId, result]) => [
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
}

const CONNECTION_FAILURE_MESSAGE =
  "connect ECONNREFUSED db.internal:5432 marker-3c9d-distinctive";

function setup(results: RefreshResults | Error) {
  const runtime = createFakeRuntime();
  const refresh = vi.fn<typeof refreshStaleBoards>(async () => {
    if (results instanceof Error) throw results;
    return results;
  });
  const { logger, logged } = createFakeLogger();
  const handler = createIngestionHandler({
    loadRuntime: async () => runtime,
    refreshStaleBoards: refresh,
    logger,
  });
  return { runtime, refresh, handler, logged };
}

describe("ingestion worker", () => {
  it("refreshes stale boards with the runtime's database, adapters, clock and the freshness window", async () => {
    const { runtime, refresh, handler } = setup(new Map());

    await handler(SCHEDULER_EVENT);

    expect(refresh).toHaveBeenCalledTimes(1);
    const [db, adapters, options] = refresh.mock.calls[0];
    expect(db).toBe(runtime.db);
    expect(adapters).toBe(runtime.adapters);
    expect(options).toMatchObject({
      now: FIXED_NOW,
      freshnessHours: BOARD_FRESHNESS_HOURS,
    });
  });

  it("returns how many boards were claimed and how each one ended", async () => {
    const { handler } = setup(
      outcomesOf([
        ["board-1", "refreshed"],
        ["board-2", "refreshed"],
        ["board-3", "failed"],
        ["board-4", "lease_lost"],
      ]),
    );

    await expect(handler({})).resolves.toEqual({
      boardsClaimed: 4,
      refreshed: 2,
      failed: 1,
      lease_lost: 1,
    });
  });

  it("reports zero counts when no board is stale", async () => {
    const { handler } = setup(new Map());

    await expect(handler({})).resolves.toEqual({
      boardsClaimed: 0,
      refreshed: 0,
      failed: 0,
      lease_lost: 0,
    });
  });

  it("completes normally when every board fails because failures are outcomes", async () => {
    const { handler } = setup(
      outcomesOf([
        ["board-1", "failed"],
        ["board-2", "failed"],
      ]),
    );

    await expect(handler({})).resolves.toMatchObject({
      boardsClaimed: 2,
      failed: 2,
      refreshed: 0,
    });
  });

  it.each([
    ["an empty event", {}],
    ["a scheduler event", SCHEDULER_EVENT],
    ["an event with extra fields", { runDate: "2026-12-23", source: "manual" }],
  ])("accepts %s", async (_name, event) => {
    const { handler } = setup(new Map());

    await expect(handler(event)).resolves.toBeDefined();
  });

  it.each([
    ["a string", "refresh now"],
    ["null", null],
    ["an array", [SCHEDULER_EVENT]],
  ])(
    "rejects %s as an event without refreshing anything",
    async (_name, event) => {
      const { refresh, handler } = setup(new Map());

      await expect(handler(event)).rejects.toThrow();

      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("lets an infrastructure error propagate and logs its class but not its message", async () => {
    const failure = new TypeError(CONNECTION_FAILURE_MESSAGE);
    const { handler, logged } = setup(failure);

    await expect(handler({})).rejects.toBe(failure);

    expect(logged()).toContain("TypeError");
    expect(logged()).not.toContain("3c9d-distinctive");
  });

  it("rejects without refreshing when the runtime cannot be loaded", async () => {
    const refresh = vi.fn<typeof refreshStaleBoards>();
    const { logger } = createFakeLogger();
    const handler = createIngestionHandler({
      loadRuntime: async () => {
        throw new Error("Missing secrets: DATABASE_URL");
      },
      refreshStaleBoards: refresh,
      logger,
    });

    await expect(handler({})).rejects.toThrow("Missing secrets");

    expect(refresh).not.toHaveBeenCalled();
  });
});
