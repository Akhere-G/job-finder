// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { applyRetention } from "@/lib/retention/apply-retention";
import { createRetentionHandler } from "@/workers/retention";
import {
  createFakeLogger,
  createFakeRuntime,
  FIXED_NOW,
  SCHEDULER_EVENT,
} from "./fake-worker-runtime";

describe("retention worker", () => {
  it("applies retention with the runtime's database and clock and logs only the counts", async () => {
    const runtime = createFakeRuntime();
    const counts = {
      jobsCleared: 2,
      searchRunsDeleted: 5,
      notificationsDeleted: 1,
      jobInsightsDeleted: 3,
      dailyMatchesDeleted: 4,
      matchRunsDeleted: 2,
    };
    const task = vi.fn<typeof applyRetention>(async () => counts);
    const fake = createFakeLogger();
    const handler = createRetentionHandler({
      loadRuntime: async () => runtime,
      applyRetention: task,
      logger: fake.logger,
    });

    await expect(handler(SCHEDULER_EVENT)).resolves.toEqual(counts);

    const [deps] = task.mock.calls[0];
    expect(deps.db).toBe(runtime.db);
    expect(deps.now()).toEqual(FIXED_NOW);
    expect(fake.entries).toContainEqual({
      level: "info",
      event: "retention_applied",
      details: counts,
    });
  });

  it("logs the error class and rethrows so the failure alarms", async () => {
    const failure = new RangeError("timeout marker-7d2f-distinctive");
    const fake = createFakeLogger();
    const handler = createRetentionHandler({
      loadRuntime: async () => createFakeRuntime(),
      applyRetention: async () => {
        throw failure;
      },
      logger: fake.logger,
    });

    await expect(handler(SCHEDULER_EVENT)).rejects.toBe(failure);
    expect(fake.logged()).toContain("retention_failed");
    expect(fake.logged()).toContain("RangeError");
    expect(fake.logged()).not.toContain("7d2f-distinctive");
  });
});
