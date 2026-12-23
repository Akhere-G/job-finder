import { z } from "zod";
import type { Logger } from "@/lib/logging/logger";
import { listEmbeddingBatches } from "@/lib/workflow/embedding-tasks";
import { loadRuntime, logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

const eventSchema = z.looseObject({});

type ListEmbeddingBatchesDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  listEmbeddingBatches: typeof listEmbeddingBatches;
  logger: Logger;
};

export function createListEmbeddingBatchesHandler(
  deps: ListEmbeddingBatchesDeps,
) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "list_embedding_batches_failed",
      async () => {
        eventSchema.parse(event);
        const { db, now } = await deps.loadRuntime();
        return deps.listEmbeddingBatches({ db, now });
      },
    );
  };
}

export const handler = createListEmbeddingBatchesHandler({
  loadRuntime,
  listEmbeddingBatches,
  logger,
});
