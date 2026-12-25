import { z } from "zod";
import { errorName } from "@/lib/auth/log";
import {
  executeSearchRun,
  SearchRunNotFoundError,
} from "@/lib/matching/execute-search-run";
import { SEARCH_RUN_REQUEST_SCHEMA_VERSION } from "@/lib/matching/search-run-request";
import type { Logger } from "@/lib/logging/logger";
import { loadRuntime, logger } from "./runtime";
import type { WorkerRuntime } from "./runtime/worker-runtime";

const eventSchema = z.looseObject({
  Records: z.array(
    z.looseObject({ messageId: z.string().min(1), body: z.string() }),
  ),
});
const bodySchema = z.strictObject({
  schemaVersion: z.literal(SEARCH_RUN_REQUEST_SCHEMA_VERSION),
  searchRunId: z.uuid(),
});
const UNFINISHED_STATUSES = new Set(["pending", "running"]);

type MatchingDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  executeSearchRun: typeof executeSearchRun;
  logger: Logger;
};

type BatchResponse = { batchItemFailures: { itemIdentifier: string }[] };

function parseSearchRunId(body: string): string | null {
  try {
    const parsed = bodySchema.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data.searchRunId : null;
  } catch {
    return null;
  }
}

export function createMatchingHandler(deps: MatchingDeps) {
  return async function handler(event: unknown): Promise<BatchResponse> {
    const { Records: records } = eventSchema.parse(event);
    const runtime = await deps.loadRuntime();
    const batchItemFailures: BatchResponse["batchItemFailures"] = [];

    for (const record of records) {
      const searchRunId = parseSearchRunId(record.body);
      if (!searchRunId) {
        deps.logger.error("matching_record_invalid", {
          messageId: record.messageId,
        });
        batchItemFailures.push({ itemIdentifier: record.messageId });
        continue;
      }
      try {
        const result = await deps.executeSearchRun(
          {
            db: runtime.db,
            now: runtime.now,
            embedder: runtime.matchingEmbedder,
          },
          searchRunId,
        );
        deps.logger.info("matching_run_finished", {
          searchRunId,
          messageId: record.messageId,
          status: result.status,
        });
        if (UNFINISHED_STATUSES.has(result.status)) {
          batchItemFailures.push({ itemIdentifier: record.messageId });
        }
      } catch (error) {
        if (error instanceof SearchRunNotFoundError) {
          deps.logger.info("matching_run_missing", {
            searchRunId,
            messageId: record.messageId,
          });
          continue;
        }
        deps.logger.error("matching_run_failed", {
          searchRunId,
          errorClass: errorName(error),
        });
        batchItemFailures.push({ itemIdentifier: record.messageId });
      }
    }
    return { batchItemFailures };
  };
}

export const handler = createMatchingHandler({
  loadRuntime,
  executeSearchRun,
  logger,
});
