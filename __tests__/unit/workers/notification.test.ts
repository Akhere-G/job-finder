// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  DigestDeliveryFailedError,
  type processDigestRequest,
} from "@/lib/notifications/deliver-digest";
import { createNotificationHandler } from "@/workers/notification";
import type { NotificationRuntime } from "@/workers/runtime/notification-runtime";
import {
  createFakeLogger,
  createFakeRuntime,
  FIXED_NOW,
} from "./fake-worker-runtime";

const FIRST_RUN_ID = "0b6f1c1e-4d6a-4f43-9a5e-0f1b2c3d4e51";
const SECOND_RUN_ID = "9a7c2d3f-5e1b-4a86-8b1d-3c4d5e6f7a82";

function record(messageId: string, body: string) {
  return { messageId, body };
}

function digestRecord(messageId: string, searchRunId: string) {
  return record(
    messageId,
    JSON.stringify({ schemaVersion: 2, matchRunId: searchRunId }),
  );
}

function setup(
  process: typeof processDigestRequest = async () => ({ status: "sent" }),
) {
  const runtime: NotificationRuntime = {
    db: createFakeRuntime().db,
    now: () => FIXED_NOW,
    emailSender: { deliver: async () => ({ providerMessageId: null }) },
    links: {
      appUrl: "https://buzzscout.example",
      unsubscribeSecret: "u".repeat(40),
    },
  };
  const processRequest = vi.fn<typeof processDigestRequest>(process);
  const fake = createFakeLogger();
  const handler = createNotificationHandler({
    loadRuntime: async () => runtime,
    processDigestRequest: processRequest,
    logger: fake.logger,
  });
  return { runtime, processRequest, handler, entries: fake.entries };
}

describe("notification worker", () => {
  it("processes each record's run with the runtime", async () => {
    const { runtime, processRequest, handler } = setup();

    const result = await handler({
      Records: [
        digestRecord("m-1", FIRST_RUN_ID),
        digestRecord("m-2", SECOND_RUN_ID),
      ],
    });

    expect(result).toEqual({ batchItemFailures: [] });
    expect(processRequest.mock.calls[0]).toEqual([runtime, FIRST_RUN_ID]);
    expect(processRequest.mock.calls[1][1]).toBe(SECOND_RUN_ID);
  });

  it("reports an invalid body and a failed delivery so only they are retried", async () => {
    const { handler, entries } = setup(async (_deps, searchRunId) => {
      if (searchRunId === SECOND_RUN_ID)
        throw new DigestDeliveryFailedError("timeout");
      return { status: "sent" };
    });

    const result = await handler({
      Records: [
        record(
          "bad",
          JSON.stringify({ matchRunId: FIRST_RUN_ID, email: "x@y.z" }),
        ),
        digestRecord("good", FIRST_RUN_ID),
        digestRecord("failing", SECOND_RUN_ID),
      ],
    });

    expect(result).toEqual({
      batchItemFailures: [
        { itemIdentifier: "bad" },
        { itemIdentifier: "failing" },
      ],
    });
    expect(entries).toContainEqual({
      level: "error",
      event: "digest_delivery_failed",
      details: {
        matchRunId: SECOND_RUN_ID,
        messageId: "failing",
        errorCode: "timeout",
      },
    });
  });

  it("acknowledges outcomes that need no retry", async () => {
    const { handler, entries } = setup(async () => ({
      status: "ineligible",
      reason: "digests_off",
    }));

    const result = await handler({
      Records: [digestRecord("m-1", FIRST_RUN_ID)],
    });

    expect(result).toEqual({ batchItemFailures: [] });
    expect(entries).toContainEqual({
      level: "info",
      event: "digest_processed",
      details: {
        matchRunId: FIRST_RUN_ID,
        messageId: "m-1",
        status: "ineligible",
        reason: "digests_off",
      },
    });
  });
});
