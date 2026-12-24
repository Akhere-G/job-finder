import { z } from "zod";
import { errorName } from "@/lib/auth/log";
import { BOARD_FRESHNESS_HOURS } from "@/lib/config/parse-config";
import { refreshStaleBoards } from "@/lib/jobs/refresh-board";
import {
  parseLogContext,
  withLogContext,
  type Logger,
} from "@/lib/logging/logger";
import { loadRuntime, logger } from "./runtime";
import type { WorkerRuntime } from "./runtime/worker-runtime";

const HALF_OF_BOARDS_DIVISOR = 2;

const eventSchema = z.looseObject({});

type IngestionDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  refreshStaleBoards: typeof refreshStaleBoards;
  logger: Logger;
};

export type IngestionSummary = {
  boardsClaimed: number;
  refreshed: number;
  failed: number;
  lease_lost: number;
};

function isMajorOutage({ boardsClaimed, failed }: IngestionSummary): boolean {
  return boardsClaimed > 0 && failed * HALF_OF_BOARDS_DIVISOR >= boardsClaimed;
}

function summarise(
  results: Awaited<ReturnType<typeof refreshStaleBoards>>,
): IngestionSummary {
  const summary: IngestionSummary = {
    boardsClaimed: results.size,
    refreshed: 0,
    failed: 0,
    lease_lost: 0,
  };
  for (const { result } of results.values()) {
    if (result === "refreshed") summary.refreshed += 1;
    else if (result === "failed") summary.failed += 1;
    else summary.lease_lost += 1;
  }
  return summary;
}

export function createIngestionHandler(deps: IngestionDeps) {
  return async function handler(event: unknown): Promise<IngestionSummary> {
    eventSchema.parse(event);
    const logger = withLogContext(deps.logger, parseLogContext(event));
    try {
      const runtime = await deps.loadRuntime();
      const results = await deps.refreshStaleBoards(
        runtime.db,
        runtime.adapters,
        { now: runtime.now(), freshnessHours: BOARD_FRESHNESS_HOURS },
      );
      for (const [boardId, { result }] of results) {
        logger.info("board_refresh_result", { boardId, outcome: result });
      }
      const summary = summarise(results);
      logger.info("ingestion_completed", summary);
      if (isMajorOutage(summary)) {
        logger.error("major_outage", {
          totalBoards: summary.boardsClaimed,
          failedBoards: summary.failed,
        });
      }
      return summary;
    } catch (error) {
      logger.error("ingestion_failed", { errorClass: errorName(error) });
      throw error;
    }
  };
}

export const handler = createIngestionHandler({
  loadRuntime,
  refreshStaleBoards,
  logger,
});
