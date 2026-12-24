import { z } from "zod";
import { errorName } from "@/lib/auth/log";
import { createSsmSecretReader } from "@/lib/config/ssm-secret-reader";
import type { Logger } from "@/lib/logging/logger";
import {
  DigestDeliveryFailedError,
  processDigestRequest,
} from "@/lib/notifications/deliver-digest";
import { digestRequestSchema } from "@/lib/notifications/digest-request";
import { logger } from "./runtime";
import {
  createNotificationRuntimeLoader,
  type NotificationRuntime,
} from "./runtime/notification-runtime";

const eventSchema = z.looseObject({
  Records: z.array(
    z.looseObject({ messageId: z.string().min(1), body: z.string() }),
  ),
});

type NotificationDeps = {
  loadRuntime: () => Promise<NotificationRuntime>;
  processDigestRequest: typeof processDigestRequest;
  logger: Logger;
};

type BatchResponse = { batchItemFailures: { itemIdentifier: string }[] };

function parseSearchRunId(body: string): string | null {
  try {
    const parsed = digestRequestSchema.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data.searchRunId : null;
  } catch {
    return null;
  }
}

function failureDetails(error: unknown): Record<string, string> {
  if (error instanceof DigestDeliveryFailedError) {
    return { errorCode: error.code };
  }
  return { errorClass: errorName(error) };
}

export function createNotificationHandler(deps: NotificationDeps) {
  return async function handler(event: unknown): Promise<BatchResponse> {
    const { Records: records } = eventSchema.parse(event);
    const runtime = await deps.loadRuntime();
    const batchItemFailures: BatchResponse["batchItemFailures"] = [];

    for (const record of records) {
      const { messageId } = record;
      const searchRunId = parseSearchRunId(record.body);
      if (!searchRunId) {
        deps.logger.error("digest_record_invalid", { messageId });
        batchItemFailures.push({ itemIdentifier: messageId });
        continue;
      }
      try {
        const outcome = await deps.processDigestRequest(runtime, searchRunId);
        deps.logger.info("digest_processed", {
          searchRunId,
          messageId,
          ...outcome,
        });
      } catch (error) {
        deps.logger.error("digest_delivery_failed", {
          searchRunId,
          messageId,
          ...failureDetails(error),
        });
        batchItemFailures.push({ itemIdentifier: messageId });
      }
    }
    return { batchItemFailures };
  };
}

export const handler = createNotificationHandler({
  loadRuntime: createNotificationRuntimeLoader({
    env: process.env,
    secretReader: createSsmSecretReader(),
  }),
  processDigestRequest,
  logger,
});
