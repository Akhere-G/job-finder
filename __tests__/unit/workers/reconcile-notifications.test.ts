// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { reconcileNotifications } from "@/lib/workflow/reconcile-notifications";
import { createReconcileNotificationsHandler } from "@/workers/reconcile-notifications";
import { notificationQueueFromEnv } from "@/workers/runtime/notification-queue";
import { createFakeLogger, createFakeRuntime } from "./fake-worker-runtime";

const RUN_DATE = "2026-12-23";

describe("reconcile notifications worker", () => {
  it("re-publishes through the notifications queue and logs the count", async () => {
    const runtime = createFakeRuntime();
    const publishDigestRequest = vi.fn(async () => undefined);
    const reconcile = vi.fn<typeof reconcileNotifications>(async () => ({
      republished: 2,
    }));
    const fake = createFakeLogger();
    const handler = createReconcileNotificationsHandler({
      loadRuntime: async () => runtime,
      loadQueue: () => ({ publishDigestRequest }),
      reconcileNotifications: reconcile,
      logger: fake.logger,
    });

    await expect(handler({ runDate: RUN_DATE })).resolves.toEqual({
      republished: 2,
    });

    const [deps, input] = reconcile.mock.calls[0];
    expect(deps.db).toBe(runtime.db);
    await deps.publishDigestRequest("run-1");
    expect(publishDigestRequest).toHaveBeenCalledWith("run-1");
    expect(input).toEqual({ runDate: RUN_DATE });
    expect(fake.entries).toContainEqual(
      expect.objectContaining({
        event: "notifications_reconciled",
        details: expect.objectContaining({ republished: 2 }),
      }),
    );
  });

  it("fails clearly when the queue URL is not configured", () => {
    expect(() => notificationQueueFromEnv({})).toThrow(
      /NOTIFICATIONS_QUEUE_URL/,
    );
  });
});
