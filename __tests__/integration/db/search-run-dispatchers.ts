import { executeSearchRun } from "../../../lib/matching/execute-search-run";
import { testDb } from "./index";
import { NOW } from "./search-run-fixtures";

export class QueueUnavailableError extends Error {}

export function recordingDispatcher({ failing = false } = {}) {
  const sent: string[] = [];
  return {
    sent,
    dispatchSearchRun: async (searchRunId: string) => {
      if (failing) throw new QueueUnavailableError("queue unavailable");
      sent.push(searchRunId);
    },
  };
}

export function executingDispatcher() {
  const sent: string[] = [];
  return {
    sent,
    dispatchSearchRun: async (searchRunId: string) => {
      sent.push(searchRunId);
      await executeSearchRun({ db: testDb, now: () => NOW }, searchRunId);
    },
  };
}
