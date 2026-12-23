import { z } from "zod";
import { errorName } from "@/lib/auth/log";
import { EMBEDDING_DAILY_JOB_LIMIT } from "@/lib/config/parse-config";
import {
  embedPendingJobs,
  type EmbedPendingJobsResult,
} from "@/lib/embeddings/embed-pending-jobs";
import {
  parseLogContext,
  withLogContext,
  type Logger,
} from "@/lib/logging/logger";
import { loadRuntime, logger } from "./runtime";
import type { WorkerRuntime } from "./runtime/worker-runtime";

const eventSchema = z.looseObject({});

type EmbeddingDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  embedPendingJobs: typeof embedPendingJobs;
  logger: Logger;
};

export class EmbeddingRunFailedError extends Error {}

export function createEmbeddingHandler(deps: EmbeddingDeps) {
  return async function handler(
    event: unknown,
  ): Promise<EmbedPendingJobsResult> {
    eventSchema.parse(event);
    const contextLogger = withLogContext(deps.logger, parseLogContext(event));
    try {
      const runtime = await deps.loadRuntime();
      const result = await deps.embedPendingJobs(
        { db: runtime.db, embedder: runtime.embedder, now: runtime.now() },
        { limit: EMBEDDING_DAILY_JOB_LIMIT },
      );
      contextLogger.info("embedding_completed", {
        embedded: result.embedded,
        skipped: result.skipped,
        failed: result.failed,
      });
      if (result.failed) {
        throw new EmbeddingRunFailedError(
          `Embedding stopped after ${result.embedded} jobs`,
        );
      }
      return result;
    } catch (error) {
      contextLogger.error("embedding_failed", { errorClass: errorName(error) });
      throw error;
    }
  };
}

export const handler = createEmbeddingHandler({
  loadRuntime,
  embedPendingJobs,
  logger,
});
