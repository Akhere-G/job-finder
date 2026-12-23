import type { Logger } from "@/lib/logging/logger";
import { ingestBoard } from "@/lib/workflow/ingest-board";
import { loadRuntime, logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type IngestBoardDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  ingestBoard: typeof ingestBoard;
  logger: Logger;
};

export function createIngestBoardHandler(deps: IngestBoardDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "ingest_board_failed",
      async () => {
        const { db, adapters, now } = await deps.loadRuntime();
        return deps.ingestBoard({ db, adapters, now }, event);
      },
    );
  };
}

export const handler = createIngestBoardHandler({
  loadRuntime,
  ingestBoard,
  logger,
});
