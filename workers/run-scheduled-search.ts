import type { Logger } from "@/lib/logging/logger";
import { runScheduledSearch } from "@/lib/workflow/run-scheduled-search";
import { loadRuntime, logger } from "./runtime";
import { runLoggedTask } from "./runtime/run-logged-task";
import type { WorkerRuntime } from "./runtime/worker-runtime";

type RunScheduledSearchDeps = {
  loadRuntime: () => Promise<WorkerRuntime>;
  runScheduledSearch: typeof runScheduledSearch;
  logger: Logger;
};

export function createRunScheduledSearchHandler(deps: RunScheduledSearchDeps) {
  return function handler(event: unknown) {
    return runLoggedTask(
      deps.logger,
      event,
      "run_scheduled_search_failed",
      async () => {
        const { db, adapters, embedder, now } = await deps.loadRuntime();
        return deps.runScheduledSearch({ db, adapters, embedder, now }, event);
      },
    );
  };
}

export const handler = createRunScheduledSearchHandler({
  loadRuntime,
  runScheduledSearch,
  logger,
});
